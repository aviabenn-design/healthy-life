/** Exercise library used to build personal plans. */
export type Equip = 'gym' | 'dumbbells' | 'none'
export type Pattern =
  | 'squat' | 'hinge' | 'lunge' | 'glute' | 'pushH' | 'pushV' | 'pullH' | 'pullV'
  | 'arms' | 'core' | 'cardio' | 'hiit' | 'mobility'
export type Limit = 'knees' | 'back' | 'neck' | 'shoulders' | 'elbows' | 'wrists' | 'hips' | 'ankles'

export const LIMIT_NAMES: Record<Limit, string> = {
  knees: 'ברכיים', back: 'גב תחתון', neck: 'צוואר וגב עליון', shoulders: 'כתפיים',
  elbows: 'מרפקים', wrists: 'שורש כף היד', hips: 'ירכיים ואגן', ankles: 'קרסוליים וכפות רגליים',
}

export interface Exercise {
  name: string
  pattern: Pattern
  equip: Equip[] // where it can be done
  avoid?: Limit[]
  impact?: boolean // jumping / high impact
  timed?: boolean // done for time, not reps
}

export const LIBRARY: Exercise[] = [
  // legs
  { name: 'סקוואט עם מוט', pattern: 'squat', equip: ['gym'], avoid: ['knees', 'back', 'neck', 'hips'] },
  { name: 'גובלט סקוואט', pattern: 'squat', equip: ['gym', 'dumbbells'], avoid: ['knees'] },
  { name: 'סקוואט לכיסא', pattern: 'squat', equip: ['none', 'dumbbells', 'gym'] },
  { name: 'סקוואט משקל גוף', pattern: 'squat', equip: ['none'], avoid: ['knees'] },
  { name: 'לחיצת רגליים', pattern: 'squat', equip: ['gym'] },
  { name: 'ישיבה על הקיר', pattern: 'squat', equip: ['none', 'dumbbells', 'gym'], timed: true },
  { name: 'דדליפט רומני', pattern: 'hinge', equip: ['gym', 'dumbbells'], avoid: ['back'] },
  { name: 'גשר ישבן', pattern: 'hinge', equip: ['none', 'dumbbells', 'gym'] },
  { name: 'כפיפת ברכיים במכונה', pattern: 'hinge', equip: ['gym'] },
  { name: 'לאנג׳ הליכה', pattern: 'lunge', equip: ['gym', 'dumbbells', 'none'], avoid: ['knees', 'hips', 'ankles'] },
  { name: 'סטפ־אפ על ספסל', pattern: 'lunge', equip: ['gym', 'dumbbells', 'none'], avoid: ['knees', 'hips'] },
  { name: 'היפ טראסט', pattern: 'glute', equip: ['gym', 'dumbbells'] },
  { name: 'קיקבק ישבן', pattern: 'glute', equip: ['gym', 'none', 'dumbbells'] },
  { name: 'הרחקת ירך בשכיבה', pattern: 'glute', equip: ['none', 'dumbbells', 'gym'], avoid: ['hips'] },
  // upper
  { name: 'לחיצת חזה במוט', pattern: 'pushH', equip: ['gym'], avoid: ['shoulders', 'wrists', 'elbows'] },
  { name: 'לחיצת חזה במשקולות', pattern: 'pushH', equip: ['gym', 'dumbbells'] },
  { name: 'לחיצת חזה במכונה', pattern: 'pushH', equip: ['gym'] },
  { name: 'שכיבות סמיכה על הקיר', pattern: 'pushH', equip: ['none', 'dumbbells'] },
  { name: 'שכיבות סמיכה', pattern: 'pushH', equip: ['none', 'dumbbells', 'gym'], avoid: ['wrists'] },
  { name: 'לחיצת כתפיים', pattern: 'pushV', equip: ['gym', 'dumbbells'], avoid: ['shoulders', 'neck'] },
  { name: 'הרחקה לצדדים', pattern: 'pushV', equip: ['gym', 'dumbbells'] },
  { name: 'פייק פוש־אפ', pattern: 'pushV', equip: ['none'], avoid: ['shoulders', 'neck', 'wrists'] },
  { name: 'חתירה בכבל', pattern: 'pullH', equip: ['gym'] },
  { name: 'חתירה במשקולת', pattern: 'pullH', equip: ['dumbbells', 'gym'], avoid: ['back'] },
  { name: 'חתירה הפוכה מתחת לשולחן', pattern: 'pullH', equip: ['none'] },
  { name: 'פולי עליון', pattern: 'pullV', equip: ['gym'] },
  { name: 'מתח בעזרת גומייה', pattern: 'pullV', equip: ['gym'], avoid: ['shoulders'] },
  { name: 'סופרמן', pattern: 'pullV', equip: ['none', 'dumbbells'], avoid: ['neck'] },
  { name: 'כפיפת מרפק', pattern: 'arms', equip: ['gym', 'dumbbells'], avoid: ['elbows'] },
  { name: 'פשיטת מרפק', pattern: 'arms', equip: ['gym', 'dumbbells'], avoid: ['elbows'] },
  { name: 'מקבילים על כיסא', pattern: 'arms', equip: ['none'], avoid: ['shoulders', 'wrists', 'elbows'] },
  // core
  { name: 'פלאנק', pattern: 'core', equip: ['none', 'dumbbells', 'gym'], timed: true },
  { name: 'דד באג', pattern: 'core', equip: ['none', 'dumbbells', 'gym'] },
  { name: 'פלאנק צידי', pattern: 'core', equip: ['none', 'dumbbells', 'gym'], timed: true },
  { name: 'הרמות רגליים', pattern: 'core', equip: ['none', 'dumbbells', 'gym'], avoid: ['back'] },
  // conditioning
  { name: 'הליכה מהירה בשיפוע', pattern: 'cardio', equip: ['gym'], avoid: ['ankles'], timed: true },
  { name: 'אופניים נייחים', pattern: 'cardio', equip: ['gym'], timed: true },
  { name: 'ריצה קלה', pattern: 'cardio', equip: ['none'], impact: true, avoid: ['knees', 'hips', 'ankles'], timed: true },
  { name: 'הליכה מהירה', pattern: 'cardio', equip: ['none', 'dumbbells', 'gym'], timed: true },
  { name: 'ברפי', pattern: 'hiit', equip: ['none', 'dumbbells', 'gym'], impact: true, avoid: ['knees', 'shoulders', 'wrists', 'ankles'], timed: true },
  { name: 'מטפס הרים', pattern: 'hiit', equip: ['none', 'dumbbells', 'gym'], avoid: ['shoulders', 'wrists'], timed: true },
  { name: 'קפיצות סקוואט', pattern: 'hiit', equip: ['none', 'dumbbells', 'gym'], impact: true, avoid: ['knees', 'hips', 'ankles'], timed: true },
  { name: 'סקייטרים', pattern: 'hiit', equip: ['none', 'dumbbells', 'gym'], impact: true, avoid: ['knees', 'hips', 'ankles'], timed: true },
  { name: 'ג׳אמפינג ג׳קס', pattern: 'hiit', equip: ['none', 'dumbbells', 'gym'], avoid: ['ankles'], impact: true, timed: true },
  { name: 'מרפק לברך בעמידה', pattern: 'hiit', equip: ['none', 'dumbbells', 'gym'], timed: true },
  { name: 'סקוואט עם הרמת ידיים', pattern: 'hiit', equip: ['none', 'dumbbells', 'gym'], timed: true },
  // mobility
  { name: 'חתול־פרה', pattern: 'mobility', equip: ['none', 'dumbbells', 'gym'], avoid: ['wrists'], timed: true },
  { name: 'מתיחת ירך קדמית', pattern: 'mobility', equip: ['none', 'dumbbells', 'gym'], timed: true },
  { name: 'תנוחת הילד', pattern: 'mobility', equip: ['none', 'dumbbells', 'gym'], timed: true },
  { name: 'סיבובי גב עליון', pattern: 'mobility', equip: ['none', 'dumbbells', 'gym'], timed: true },
  { name: 'מתיחת המסטרינג', pattern: 'mobility', equip: ['none', 'dumbbells', 'gym'], timed: true },
  { name: 'כלב מביט מטה', pattern: 'mobility', equip: ['none', 'dumbbells', 'gym'], avoid: ['shoulders', 'neck', 'wrists'], timed: true },
]
