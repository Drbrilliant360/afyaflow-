/** Budget, pantry, planned recipe, shopping list and local price reports. */
import { Router } from 'express'
import { lockAccount, q, tx, type Db } from '../db/pool.ts'
import { user } from '../services/auth.ts'
import { h } from '../lib/http.ts'
import { array, bool, date, id, int, itemId, money, object, oneOf, optional, orNull, parse, str, uniqueBy } from '../lib/validate.ts'

const GROUPS = ['Vegetables', 'Protein', 'Pantry'] as const

const budgetSchema = object({ amount: money(), people: int(1, 20), meal: str({ min: 1, max: 20 }), period: oneOf(['Per meal', 'Per day', 'Per week']) })
const pantrySchema = object({ items: array(str({ min: 1, max: 60 }), { max: 100 }) })
const shoppingSchema = object({
  items: uniqueBy(array(object({
    id: id(), name: str({ min: 1, max: 80 }), nameSw: optional(str({ max: 80 })), qty: str({ max: 40 }), group: oneOf(GROUPS),
    estimate: orNull(money()), actual: orNull(money()), bought: bool(), haveIt: bool(),
  }), { max: 200 }), (i) => i.id),
})
const mealPlanSchema = object({
  recipeId: itemId(),
  receiptTotal: orNull(money()),
  ingredients: uniqueBy(array(object({
    id: id(), name: object({ en: str({ min: 1, max: 80 }), sw: str({ max: 80 }) }), qty: str({ max: 40 }), group: oneOf(GROUPS),
    price: orNull(money()), atHome: bool(), swappedFrom: optional(id()),
  }), { max: 60 }), (i) => i.id),
})
const priceReportSchema = object({
  ingredientId: optional(id()), area: str({ min: 1, max: 120 }), observedOn: date(),
  quantity: str({ min: 1, max: 60 }), price: money(), source: str({ min: 1, max: 120 }),
})

export function foodRoutes(db: Db): Router {
  const r = Router()

  r.patch('/budget', h(async (req, res) => {
    const u = user(res), b = parse(budgetSchema, req.body)
    await db.query(
      `insert into budgets (account_id, amount, people, meal, period) values ($1,$2,$3,$4,$5)
       on conflict (account_id) do update set amount=$2, people=$3, meal=$4, period=$5`, [u.id, b.amount, b.people, b.meal, b.period])
    res.status(204).end()
  }))

  // Replace-all writes run in one transaction: a failed request never leaves half a list.
  r.put('/pantry', h(async (req, res) => {
    const u = user(res), items = [...new Set(parse(pantrySchema, req.body).items)]
    await tx(db, async (c) => {
      await lockAccount(c, u.id)
      await c.query('delete from pantry_items where account_id = $1', [u.id])
      let pos = 0
      for (const name of items) await c.query('insert into pantry_items (account_id, name, position) values ($1,$2,$3)', [u.id, name, pos++])
    })
    res.status(204).end()
  }))

  r.put('/shopping', h(async (req, res) => {
    const u = user(res), { items } = parse(shoppingSchema, req.body)
    await tx(db, async (c) => {
      await lockAccount(c, u.id)
      await c.query('delete from shopping_items where account_id = $1', [u.id])
      let pos = 0
      for (const i of items) {
        await c.query('insert into shopping_items (account_id, id, name, name_sw, qty, grp, estimate, actual, bought, have_it, position) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',
          [u.id, i.id, i.name, i.nameSw ?? null, i.qty, i.group, i.estimate, i.actual, i.bought, i.haveIt, pos++])
      }
    })
    res.status(204).end()
  }))

  /** The planned recipe with the member's own prices and swaps, and the private receipt total. */
  r.put('/meal-plan', h(async (req, res) => {
    const u = user(res), b = parse(mealPlanSchema, req.body)
    await tx(db, async (c) => {
      await lockAccount(c, u.id)
      await c.query(
        `insert into meal_plans (account_id, recipe_id, receipt_total) values ($1,$2,$3)
         on conflict (account_id) do update set recipe_id=$2, receipt_total=$3, updated_at=now()`, [u.id, b.recipeId, b.receiptTotal])
      await c.query('delete from meal_plan_ingredients where account_id = $1', [u.id])
      let pos = 0
      for (const i of b.ingredients) {
        await c.query('insert into meal_plan_ingredients (account_id, id, name_en, name_sw, qty, grp, price, at_home, swapped_from, position) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
          [u.id, i.id, i.name.en, i.name.sw, i.qty, i.group, i.price, i.atHome, i.swappedFrom ?? null, pos++])
      }
    })
    res.status(204).end()
  }))

  /** A reported price is always stored as unverified; only a reviewer can change that. */
  r.post('/price-reports', h(async (req, res) => {
    const u = user(res), b = parse(priceReportSchema, req.body)
    const rows = await q<{ id: string }>(db, 'insert into price_reports (account_id, ingredient_id, area, observed_on, quantity, price, source) values ($1,$2,$3,$4::date,$5,$6,$7) returning id::text',
      [u.id, b.ingredientId ?? '', b.area, b.observedOn, b.quantity, b.price, b.source])
    res.status(201).json({ id: rows[0].id, status: 'unverified' })
  }))

  r.get('/price-reports', h(async (_req, res) => {
    const rows = await q(db, `select id::text, ingredient_id, area, to_char(observed_on,'YYYY-MM-DD') as observed_on, quantity, price, source, status from price_reports where account_id = $1 order by created_at desc limit 200`, [user(res).id])
    res.json({ reports: rows.map((p) => ({ id: p.id, ingredientId: p.ingredient_id, area: p.area, observedOn: p.observed_on, quantity: p.quantity, price: p.price, source: p.source, status: p.status })) })
  }))

  return r
}
