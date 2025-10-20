import { Router } from 'express';
import mongoose from 'mongoose';
import Item from '../models/Item.js';
import ensureAuth from '../middleware/ensureAuth.js';

const router = Router();

function parseProjection(fields) {
  if (!fields) return undefined;
  const proj = {};
  String(fields)
    .split(',')
    .map(s => s.trim())
    .filter(Boolean)
    .forEach(f => (proj[f] = 1));
  return Object.keys(proj).length ? proj : undefined;
}

function parseSort(sort) {
  if (!sort) return undefined;
  const sortObj = {};
  String(sort)
    .split(',')
    .map(s => s.trim())
    .filter(Boolean)
    .forEach(f => {
      if (f.startsWith('-')) sortObj[f.slice(1)] = -1;
      else sortObj[f] = 1;
    });
  return Object.keys(sortObj).length ? sortObj : undefined;
}

function buildFilter({ q, title, category, minPrice, maxPrice, after }) {
  const filter = {};
  if (q) filter.$text = { $search: String(q) };
  else if (title) filter.title = { $regex: String(title), $options: 'i' };
  if (category) filter.category = String(category);
  if (minPrice != null || maxPrice != null) {
    filter.price = {};
    if (minPrice != null) filter.price.$gte = Number(minPrice);
    if (maxPrice != null) filter.price.$lte = Number(maxPrice);
  }
  if (after) filter._id = { ...(filter._id || {}), $gt: new mongoose.Types.ObjectId(String(after)) };
  return filter;
}

router.get('/', async (req, res, next) => {
  try {
    const { q, title, category, minPrice, maxPrice, fields, limit = 100, sort = '-createdAt' } = req.query;
    const filter = buildFilter({ q, title, category, minPrice, maxPrice });
    const projection = parseProjection(fields);
    const sortObj = parseSort(sort);

    const items = await Item.find(filter, projection)
      .sort(sortObj)
      .limit(Math.min(Number(limit) || 100, 200))
      .lean();

    res.render('ejs/items.ejs', { title: 'Список товарів', items });
  } catch (err) { next(err); }
});

router.get('/new', ensureAuth, (req, res) => {
  res.render('ejs/item-new.ejs', { title: 'Додати товар' });
});

router.post('/create', ensureAuth, async (req, res, next) => {
  try {
    const { title, price, category } = req.body || {};
    if (!title) return res.status(400).send('Поле "title" є обовʼязковим');
    await Item.create({
      title: String(title),
      price: price != null ? Number(price) : undefined,
      category: category || undefined
    });
    res.redirect('/items');
  } catch (err) { next(err); }
});

router.get('/api', async (req, res, next) => {
  try {
    const { q, title, category, minPrice, maxPrice, fields, limit = 100, sort = '-createdAt' } = req.query;
    const filter = buildFilter({ q, title, category, minPrice, maxPrice });
    const projection = parseProjection(fields);
    const sortObj = parseSort(sort);

    const docs = await Item.find(filter, projection)
      .sort(sortObj)
      .limit(Math.min(Number(limit) || 100, 200))
      .lean();

    res.json({ data: docs, count: docs.length });
  } catch (err) { next(err); }
});

router.get('/cursor-ndjson', async (req, res, next) => {
  try {
    const { q, title, category, minPrice, maxPrice, batch } = req.query || {};
    const filter = buildFilter({ q, title, category, minPrice, maxPrice });

    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');

    const cursor = Item.find(filter).sort({ _id: 1 }).cursor({ batchSize: batch ? Number(batch) : 200 });
    for await (const doc of cursor) res.write(JSON.stringify(doc) + '\n');
    res.end();
  } catch (err) { next(err); }
});

router.get('/cursor-page', async (req, res, next) => {
  try {
    const { limit = 50, after, q, title, category, minPrice, maxPrice } = req.query || {};
    const pageLimit = Math.min(Math.max(Number(limit) || 50, 1), 500);
    const filter = buildFilter({ q, title, category, minPrice, maxPrice, after });

    const docs = await Item.find(filter).sort({ _id: 1 }).limit(pageLimit + 1).lean();

    let nextCursor = null;
    if (docs.length > pageLimit) {
      nextCursor = String(docs[pageLimit - 1]._id);
      docs.splice(pageLimit);
    }
    res.json({ data: docs, count: docs.length, nextCursor });
  } catch (err) { next(err); }
});

router.get('/stats', async (req, res, next) => {
  try {
    const { q, title, category, minPrice, maxPrice } = req.query || {};
    const match = buildFilter({ q, title, category, minPrice, maxPrice });

    const pipeline = [
      { $match: match },
      {
        $facet: {
          overall: [
            { $group: {
                _id: null,
                totalItems: { $sum: 1 },
                avgPrice: { $avg: '$price' },
                minPrice: { $min: '$price' },
                maxPrice: { $max: '$price' },
                categoriesSet: { $addToSet: '$category' }
            }},
            { $project: {
                _id: 0,
                totalItems: 1,
                avgPrice: { $ifNull: ['$avgPrice', 0] },
                minPrice: { $ifNull: ['$minPrice', 0] },
                maxPrice: { $ifNull: ['$maxPrice', 0] },
                uniqueCategories: { $size: '$categoriesSet' }
            }}
          ],
          byCategory: [
            { $group: {
                _id: '$category',
                count: { $sum: 1 },
                avgPrice: { $avg: '$price' },
                minPrice: { $min: '$price' },
                maxPrice: { $max: '$price' }
            }},
            { $sort: { count: -1, _id: 1 } }
          ]
        }
      }
    ];

    const [resArr] = await Item.aggregate(pipeline);
    const overall = (resArr?.overall && resArr.overall[0]) || {
      totalItems: 0, avgPrice: 0, minPrice: 0, maxPrice: 0, uniqueCategories: 0
    };

    res.json({ filter: match, overall, byCategory: resArr?.byCategory || [] });
  } catch (err) { next(err); }
});

router.post('/', ensureAuth, async (req, res, next) => {
  try {
    const { title, price, category } = req.body || {};
    if (!title) return res.status(400).json({ error: 'Поле "title" є обовʼязковим' });

    const created = await Item.create({
      title: String(title),
      price: price != null ? Number(price) : undefined,
      category: category || undefined
    });
    res.status(201).json({ data: created });
  } catch (err) { next(err); }
});

router.post('/bulk', ensureAuth, async (req, res, next) => {
  try {
    const { items } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Очікується масив "items" з обʼєктами' });
    }
    const docs = await Item.insertMany(items, { ordered: false });
    res.status(201).json({ insertedCount: docs.length, data: docs });
  } catch (err) { next(err); }
});

router.patch('/:id', ensureAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ error: 'Некоректний id' });

    const update = { ...req.body };
    delete update._id;

    const doc = await Item.findByIdAndUpdate(id, update, { new: true, runValidators: true }).lean();
    if (!doc) return res.status(404).json({ error: 'Not found' });
    res.json({ data: doc });
  } catch (err) { next(err); }
});

router.patch('/', ensureAuth, async (req, res, next) => {
  try {
    const { filter, update } = req.body || {};
    if (!filter || !update) return res.status(400).json({ error: 'Потрібні "filter" і "update"' });

    const allowedSet = {};
    if (update.$set) {
      const { title, price, category } = update.$set;
      if (title !== undefined) allowedSet.title = String(title);
      if (price !== undefined) allowedSet.price = Number(price);
      if (category !== undefined) allowedSet.category = String(category);
    }
    const safeUpdate = Object.keys(allowedSet).length ? { $set: allowedSet } : null;
    if (!safeUpdate) return res.status(400).json({ error: 'Немає дозволених полів для оновлення' });

    const result = await Item.updateMany(filter, safeUpdate, { runValidators: true });
    res.json({ matchedCount: result.matchedCount ?? result.n, modifiedCount: result.modifiedCount ?? result.nModified });
  } catch (err) { next(err); }
});

router.put('/:id', ensureAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ error: 'Некоректний id' });

    const replacement = { ...req.body };
    delete replacement._id;

    const doc = await Item.findByIdAndUpdate(id, replacement, { overwrite: true, new: true, runValidators: true }).lean();
    if (!doc) return res.status(404).json({ error: 'Not found' });
    res.json({ data: doc });
  } catch (err) { next(err); }
});

router.delete('/:id', ensureAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ error: 'Некоректний id' });
    const r = await Item.deleteOne({ _id: id });
    res.json({ ok: true, deletedCount: r.deletedCount || 0 });
  } catch (err) { next(err); }
});


router.delete('/', ensureAuth, async (req, res, next) => {
  try {
    const { filter } = req.body || {};
    if (!filter) return res.status(400).json({ error: 'Потрібен "filter"' });
    const r = await Item.deleteMany(filter);
    res.json({ ok: true, deletedCount: r.deletedCount || 0 });
  } catch (err) { next(err); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ error: 'Некоректний id' });
    const doc = await Item.findById(id).lean();
    if (!doc) return res.status(404).json({ error: 'Not found' });
    res.json({ data: doc });
  } catch (err) { next(err); }
});

export default router;
