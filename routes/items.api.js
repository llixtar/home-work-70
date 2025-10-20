import { Router } from 'express';
import mongoose from 'mongoose';
import Item from '../models/Item.js';
import ensureAuth from '../middleware/ensureAuth.js';

const r = Router();
const isId = (v) => mongoose.Types.ObjectId.isValid(String(v));
const toNum = (v) => (v == null ? undefined : Number(v));

const ALLOWED_SORT = new Set([
  'createdAt', '-createdAt',
  'price', '-price',
  '_id', '-_id'
]);

function buildFilter({ q, title, category, minPrice, maxPrice, after }) {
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

  if (after && isId(after)) {
    f._id = { ...(f._id || {}), $gt: new mongoose.Types.ObjectId(String(after)) };
  }

  return f;
}

r.get('/', async (req, res, next) => {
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

    const docs = await query;
    res.json({ data: docs, meta: { count: docs.length } });
  } catch (e) { next(e); }
});

r.get('/cursor-page', async (req, res, next) => {
  try {
    const {
      limit = 20, after,
      q, title, category, minPrice, maxPrice
    } = req.query;

    if (after && !isId(after)) {
      return res.status(400).json({ error: 'Некоректний after' });
    }

    const pageLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
    const filter = buildFilter({ q, title, category, minPrice, maxPrice, after });

    const docs = await Item.find(filter)
      .sort({ _id: 1 })
      .limit(pageLimit + 1)
      .lean();

    let nextCursor = null;
    if (docs.length > pageLimit) {
      nextCursor = String(docs[pageLimit - 1]._id);
      docs.splice(pageLimit);
    }

    res.json({ data: docs, meta: { count: docs.length, nextCursor } });
  } catch (e) { next(e); }
});

r.get('/stats', async (req, res, next) => {
  try {
    const { q, title, category, minPrice, maxPrice } = req.query || {};
    const match = buildFilter({ q, title, category, minPrice, maxPrice });

    const [agg] = await Item.aggregate([
      { $match: match },
      {
        $facet: {
          overall: [
            {
              $group: {
                _id: null,
                totalItems: { $sum: 1 },
                avgPrice:   { $avg: '$price' },
                minPrice:   { $min: '$price' },
                maxPrice:   { $max: '$price' },
                categoriesSet: { $addToSet: '$category' }
              }
            },
            {
              $project: {
                _id: 0,
                totalItems: 1,
                avgPrice:   { $ifNull: ['$avgPrice', 0] },
                minPrice:   { $ifNull: ['$minPrice', 0] },
                maxPrice:   { $ifNull: ['$maxPrice', 0] },
                uniqueCategories: { $size: '$categoriesSet' }
              }
            }
          ],
          byCategory: [
            {
              $group: {
                _id: '$category',
                count: { $sum: 1 },
                avgPrice: { $avg: '$price' },
                minPrice: { $min: '$price' },
                maxPrice: { $max: '$price' }
              }
            },
            { $sort: { count: -1, _id: 1 } }
          ]
        }
      }
    ]);

    res.json({
      data: {
        overall: agg?.overall?.[0] ?? { totalItems: 0, avgPrice: 0, minPrice: 0, maxPrice: 0, uniqueCategories: 0 },
        byCategory: agg?.byCategory ?? []
      },
      meta: { ok: true }
    });
  } catch (e) { next(e); }
});

r.get('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isId(id)) return res.status(400).json({ error: 'Некоректний id' });

    const doc = await Item.findById(id).lean();
    if (!doc) return res.status(404).json({ error: 'Not found' });

    res.json({ data: doc });
  } catch (e) { next(e); }
});

r.post('/', ensureAuth, async (req, res, next) => {
  try {
    const { title, price, category } = req.body || {};
    if (!title) return res.status(400).json({ error: 'Поле "title" є обовʼязковим' });

    const p = toNum(price);
    if (price != null && Number.isNaN(p)) {
      return res.status(400).json({ error: 'price має бути числом' });
    }

    const created = await Item.create({
      title: String(title),
      price: p,
      category: category || undefined
    });

    res.status(201).json({ data: created });
  } catch (e) { next(e); }
});

r.patch('/:id', ensureAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isId(id)) return res.status(400).json({ error: 'Некоректний id' });

    const update = {};
    if (req.body.title != null)    update.title = String(req.body.title);
    if (req.body.category != null) update.category = String(req.body.category);
    if (req.body.price != null) {
      const p = toNum(req.body.price);
      if (Number.isNaN(p)) return res.status(400).json({ error: 'price має бути числом' });
      update.price = p;
    }

    const doc = await Item.findByIdAndUpdate(
      id,
      { $set: update },
      { new: true, runValidators: true }
    ).lean();

    if (!doc) return res.status(404).json({ error: 'Not found' });
    res.json({ data: doc });
  } catch (e) { next(e); }
});

r.delete('/:id', ensureAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isId(id)) return res.status(400).json({ error: 'Некоректний id' });

    const rlt = await Item.deleteOne({ _id: id });
    res.json({ ok: true, deletedCount: rlt.deletedCount || 0 });
  } catch (e) { next(e); }
});

export default r;
