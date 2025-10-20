import { Router } from 'express';
import mongoose from 'mongoose';
import Item from '../models/Item.js';
import ensureAuth from '../middleware/ensureAuth.js';

const r = Router();

const ALLOWED_SORT = new Set([
  'createdAt', '-createdAt',
  'price', '-price',
  '_id', '-_id',
]);

const toNum = (v) => (v == null || v === '' ? undefined : Number(v));

function buildFilter({ q, title, category, minPrice, maxPrice }) {
  const f = {};

  if (q) {
    f.$text = { $search: String(q) };
  } else if (title) {
    f.title = { $regex: String(title), $options: 'i' };
  }

  if (category) f.category = String(category);

  const minP = toNum(minPrice);
  const maxP = toNum(maxPrice);
  if (minP != null || maxP != null) {
    f.price = {};
    if (minP != null) f.price.$gte = minP;
    if (maxP != null) f.price.$lte = maxP;
  }

  return f;
}

r.get('/items', async (req, res, next) => {
  try {
    const {
      q, title, category, minPrice, maxPrice,
      limit = 20, sort = '-createdAt'
    } = req.query;

    const pageLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
    const sortParam = ALLOWED_SORT.has(String(sort)) ? String(sort) : '-createdAt';

    const filter = buildFilter({ q, title, category, minPrice, maxPrice });

    const query = Item.find(filter).limit(pageLimit).lean();

    if (q) {
      query.select({ score: { $meta: 'textScore' } })
           .sort({ score: { $meta: 'textScore' } });
    } else {
      query.sort(sortParam);
    }

    const items = await query;

    res.render('ejs/items.ejs', {
      title: 'Список товарів',
      items,
      filters: {
        q: q ?? '',
        title: title ?? '',
        category: category ?? '',
        minPrice: minPrice ?? '',
        maxPrice: maxPrice ?? '',
        sort: sortParam,
        limit: pageLimit
      }
    });
  } catch (e) { next(e); }
});

r.get('/items/new', ensureAuth, (req, res) => {
  res.render('ejs/item-new.ejs', { title: 'Додати товар' });
});

r.post('/items/create', ensureAuth, async (req, res, next) => {
  try {
    const { title, price, category } = req.body || {};
    if (!title) return res.status(400).send('Поле "title" є обовʼязковим');

    const p = toNum(price);
    if (price != null && Number.isNaN(p)) {
      return res.status(400).send('Поле "price" має бути числом');
    }

    await Item.create({
      title: String(title),
      price: p,
      category: category || undefined
    });

    res.redirect('/items');
  } catch (e) { next(e); }
});

export default r;
