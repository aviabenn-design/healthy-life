/** Recipes: ideas from BARI and recipes people share, with photos, likes and comments. */
import { supabase } from './repo'

export interface Recipe {
  id: string
  userId: string | null
  authorName: string
  title: string
  description: string
  ingredients: string[]
  steps: string[]
  difficulty: 1 | 2 | 3
  minutes: number
  servings: number
  kcal?: number; protein?: number; carbs?: number; fat?: number // per serving
  imageUrl?: string
  emoji: string
  tags: string[]
  createdAt: string
  likes: number
  liked: boolean
  comments: number
}

export interface Comment { id: string; userId: string; authorName: string; body: string; createdAt: string }

export const DIFFICULTY = { 1: 'קל', 2: 'בינוני', 3: 'מאתגר' } as const
export const TAGS = ['ארוחת בוקר', 'צהריים', 'ערב', 'נשנוש', 'אחרי אימון', 'עתיר חלבון', 'צמחוני', 'טבעוני', 'דל פחמימות', 'הכנה מראש', 'מתוק']

type Row = Record<string, unknown>
const lines = (s: unknown) => String(s ?? '').split('\n').map(x => x.trim()).filter(Boolean)
const opt = (v: unknown) => (v === null || v === undefined ? undefined : Number(v))

async function me() {
  return (await supabase?.auth.getUser())?.data.user?.id ?? null
}

export async function listRecipes(): Promise<Recipe[]> {
  if (!supabase) return []
  const uid = await me()
  const { data, error } = await supabase.from('recipes')
    .select('*, recipe_comments(count), recipe_likes(user_id)')
    .order('created_at', { ascending: false }).limit(200)
  if (error) throw error
  return (data as Row[]).map(r => {
    const likes = (r.recipe_likes as { user_id: string }[]) ?? []
    return {
      id: String(r.id), userId: (r.user_id as string) ?? null, authorName: String(r.author_name),
      title: String(r.title), description: String(r.description ?? ''),
      ingredients: lines(r.ingredients), steps: lines(r.steps),
      difficulty: Number(r.difficulty) as 1 | 2 | 3, minutes: Number(r.minutes), servings: Number(r.servings),
      kcal: opt(r.kcal), protein: opt(r.protein), carbs: opt(r.carbs), fat: opt(r.fat),
      imageUrl: (r.image_url as string) || undefined, emoji: String(r.emoji ?? '🍽️'), tags: (r.tags as string[]) ?? [],
      createdAt: String(r.created_at),
      likes: likes.length, liked: !!uid && likes.some(l => l.user_id === uid),
      comments: Number((r.recipe_comments as { count: number }[])?.[0]?.count ?? 0),
    }
  })
}

export async function myUserId() { return me() }

export async function toggleLike(r: Recipe) {
  if (!supabase) return
  if (r.liked) await supabase.from('recipe_likes').delete().eq('recipe_id', r.id).eq('user_id', (await me())!)
  else await supabase.from('recipe_likes').insert({ recipe_id: r.id })
}

export async function listComments(recipeId: string): Promise<Comment[]> {
  if (!supabase) return []
  const { data, error } = await supabase.from('recipe_comments').select('*').eq('recipe_id', recipeId).order('created_at')
  if (error) throw error
  return (data as Row[]).map(c => ({ id: String(c.id), userId: String(c.user_id), authorName: String(c.author_name), body: String(c.body), createdAt: String(c.created_at) }))
}

export async function addComment(recipeId: string, body: string) {
  if (!supabase) return
  const { error } = await supabase.from('recipe_comments').insert({ recipe_id: recipeId, body: body.trim().slice(0, 500) })
  if (error) throw error
}

export async function deleteComment(id: string) {
  await supabase?.from('recipe_comments').delete().eq('id', id)
}

/** Shrinks a photo to at most 1280 px and JPEG, so uploads are fast and small. */
async function compress(file: File): Promise<Blob> {
  const img = await createImageBitmap(file)
  const scale = Math.min(1, 1280 / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return await new Promise<Blob>((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('image'))), 'image/jpeg', 0.82))
}

export interface NewRecipe {
  title: string; description: string; ingredients: string; steps: string
  difficulty: 1 | 2 | 3; minutes: number; servings: number
  kcal?: number; protein?: number; carbs?: number; fat?: number
  tags: string[]; photo?: File
}

export async function createRecipe(r: NewRecipe) {
  if (!supabase) throw new Error('offline')
  const uid = await me()
  if (!uid) throw new Error('not signed in')
  let image_url: string | null = null
  if (r.photo) {
    const blob = await compress(r.photo)
    const path = `${uid}/${crypto.randomUUID()}.jpg`
    const { error } = await supabase.storage.from('recipe-images').upload(path, blob, { contentType: 'image/jpeg' })
    if (error) throw error
    image_url = supabase.storage.from('recipe-images').getPublicUrl(path).data.publicUrl
  }
  const { error } = await supabase.from('recipes').insert({
    title: r.title.trim(), description: r.description.trim() || null,
    ingredients: r.ingredients.trim(), steps: r.steps.trim(),
    difficulty: r.difficulty, minutes: r.minutes, servings: r.servings,
    kcal: r.kcal ?? null, protein: r.protein ?? null, carbs: r.carbs ?? null, fat: r.fat ?? null,
    tags: r.tags, image_url, emoji: '🍽️',
  })
  if (error) throw error
}

export async function deleteRecipe(r: Recipe) {
  if (!supabase) return
  if (r.imageUrl) {
    const path = r.imageUrl.split('/recipe-images/')[1]
    if (path) await supabase.storage.from('recipe-images').remove([path])
  }
  await supabase.from('recipes').delete().eq('id', r.id)
}
