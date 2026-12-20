/** Barcode products: look up nutrition by barcode in our own table first, then Open Food Facts
 *  (a free, open product database). Values are kept per 100 g / 100 ml. */
import { supabase } from './repo'

export interface Product {
  code: string
  name: string
  brand?: string
  image?: string
  per100: { kcal: number; protein: number; carbs: number; fat: number }
  servingG?: number // one serving, in g or ml
  packageG?: number // whole package
  liquid: boolean // ml instead of g
  source: 'app' | 'off'
}

const num = (v: unknown) => {
  const n = typeof v === 'string' ? parseFloat(v.replace(',', '.')) : Number(v)
  return Number.isFinite(n) && n >= 0 ? n : undefined
}
const r1 = (n: number) => Math.round(n * 10) / 10

export const cleanCode = (s: string) => s.replace(/\D/g, '')

async function fromApp(code: string): Promise<Product | null> {
  if (!supabase) return null
  const { data } = await supabase.from('products').select('*').eq('code', code).maybeSingle()
  if (!data) return null
  return {
    code, name: data.name, brand: data.brand ?? undefined,
    per100: { kcal: +data.kcal_100, protein: +data.protein_100, carbs: +data.carbs_100, fat: +data.fat_100 },
    servingG: data.serving_g ? +data.serving_g : undefined, packageG: data.package_g ? +data.package_g : undefined,
    liquid: !!data.liquid, source: 'app',
  }
}

async function fromOpenFoodFacts(code: string): Promise<Product | null> {
  const fields = 'product_name,product_name_he,generic_name,brands,image_front_small_url,nutriments,serving_quantity,product_quantity,product_quantity_unit,quantity'
  const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${fields}`)
  if (!res.ok) return null
  const j = await res.json()
  const p = j?.product
  if (j?.status !== 1 || !p) return null
  const n = p.nutriments ?? {}
  // Some products only list kJ
  const kcal = num(n['energy-kcal_100g']) ?? (num(n.energy_100g) !== undefined ? num(n.energy_100g)! / 4.184 : undefined)
  if (kcal === undefined) return null
  const name = p.product_name_he || p.product_name || p.generic_name
  if (!name) return null
  const quantity = String(p.quantity ?? '')
  const liquid = /ml|מ"ל|מל|\bl\b|ליטר/i.test(quantity) || p.product_quantity_unit === 'ml'
  return {
    code, name: String(name).trim(), brand: p.brands ? String(p.brands).split(',')[0].trim() : undefined,
    image: p.image_front_small_url || undefined,
    per100: { kcal: Math.round(kcal), protein: r1(num(n.proteins_100g) ?? 0), carbs: r1(num(n.carbohydrates_100g) ?? 0), fat: r1(num(n.fat_100g) ?? 0) },
    servingG: num(p.serving_quantity) || undefined, packageG: num(p.product_quantity) || undefined,
    liquid, source: 'off',
  }
}

/** null = not found anywhere (the user can type the label values). Throws on network failure. */
export async function lookupBarcode(raw: string): Promise<Product | null> {
  const code = cleanCode(raw)
  if (code.length < 6) return null
  return (await fromApp(code).catch(() => null)) ?? (await fromOpenFoodFacts(code))
}

/** Saves a product the user typed from the label, so it's found next time (for everyone). */
export async function saveProduct(p: Product) {
  if (!supabase) return
  await supabase.from('products').upsert({
    code: p.code, name: p.name, brand: p.brand ?? null,
    kcal_100: p.per100.kcal, protein_100: p.per100.protein, carbs_100: p.per100.carbs, fat_100: p.per100.fat,
    serving_g: p.servingG ?? null, package_g: p.packageG ?? null, liquid: p.liquid,
  })
}

/** Nutrition for an amount in g/ml. */
export function forAmount(p: Product, grams: number) {
  const f = grams / 100
  return {
    kcal: Math.round(p.per100.kcal * f), protein: Math.round(p.per100.protein * f),
    carbs: Math.round(p.per100.carbs * f), fat: Math.round(p.per100.fat * f),
  }
}

/** Starts the camera and calls onCode once per new barcode. Returns a stop function. */
export async function startScanner(video: HTMLVideoElement, onCode: (code: string) => void): Promise<() => void> {
  const { BrowserMultiFormatReader } = await import('@zxing/browser')
  const { BarcodeFormat, DecodeHintType } = await import('@zxing/library')
  const hints = new Map()
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E, BarcodeFormat.CODE_128])
  const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 150 })
  let last = ''
  const controls = await reader.decodeFromConstraints(
    { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false },
    video,
    result => {
      const code = result?.getText()
      if (code && code !== last) { last = code; onCode(code) }
    },
  )
  return () => controls.stop()
}
