import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import MenuCategory from '../src/models/MenuCategory.js';
import MenuItem from '../src/models/MenuItem.js';
import { updateAdminMenuItem } from '../src/services/adminMenu.service.js';
import { PERMISSIONS } from '../src/config/permissions.js';
import { ROLES } from '../src/config/constants.js';
import { startTestDatabase, stopTestDatabase, clearDatabase } from './helpers/db.js';

async function seedItem() {
  const category = await MenuCategory.create({ name: 'Meals', slug: 'meals', kind: 'food', sortOrder: 1, isVisible: true });
  return MenuItem.create({
    name: 'Original Meal',
    slug: 'original-meal',
    description: 'Original description',
    category: category._id,
    price: 5000,
    currency: 'RWF',
    isAvailable: false,
    isFeatured: false,
    image: { url: 'https://images.example.com/original.jpg', publicId: '', alt: 'Original' },
    gallery: [{ url: 'https://images.example.com/g1.jpg', publicId: '', alt: 'G1' }],
    dataSource: 'admin',
  });
}

const editorOnly = {
  id: new mongoose.Types.ObjectId().toString(),
  role: ROLES.STAFF,
  permissions: [PERMISSIONS.ADMIN_ACCESS, PERMISSIONS.MENU_VIEW, PERMISSIONS.MENU_ITEMS_UPDATE],
};
const imageOnly = {
  id: new mongoose.Types.ObjectId().toString(),
  role: ROLES.STAFF,
  permissions: [PERMISSIONS.ADMIN_ACCESS, PERMISSIONS.MENU_VIEW, PERMISSIONS.MENU_IMAGES_MANAGE],
};

describe('updateAdminMenuItem backend field authorization', () => {
  beforeAll(async () => { await startTestDatabase(); });
  afterAll(async () => { await stopTestDatabase(); });
  beforeEach(async () => { await clearDatabase(); });

  it('menu editor without image permission can update name/price', async () => {
    const item = await seedItem();
    const updated = await updateAdminMenuItem(String(item._id), { name: 'New Name', price: 7000 }, editorOnly);
    expect(updated.name).toBe('New Name');
    expect(updated.price).toBe(7000);
    const reloaded = await MenuItem.findById(item._id).lean();
    expect(reloaded.name).toBe('New Name');
    expect(reloaded.price).toBe(7000);
    expect(reloaded.image.url).toBe('https://images.example.com/original.jpg');
  });

  it('menu editor without image permission cannot change primary image and does not partially save', async () => {
    const item = await seedItem();
    await expect(
      updateAdminMenuItem(String(item._id), { name: 'Should Not Save', image: { url: 'https://evil.example.com/x.jpg', publicId: '', alt: 'x' } }, editorOnly),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
    const reloaded = await MenuItem.findById(item._id).lean();
    expect(reloaded.name).toBe('Original Meal');
    expect(reloaded.image.url).toBe('https://images.example.com/original.jpg');
  });

  it('menu editor without image permission cannot change gallery and does not partially save', async () => {
    const item = await seedItem();
    await expect(
      updateAdminMenuItem(String(item._id), { gallery: [] }, editorOnly),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
    const reloaded = await MenuItem.findById(item._id).lean();
    expect(reloaded.gallery).toHaveLength(1);
    expect(reloaded.gallery[0].url).toBe('https://images.example.com/g1.jpg');
  });

  it('image manager can change primary image', async () => {
    const item = await seedItem();
    const updated = await updateAdminMenuItem(String(item._id), { image: { url: 'https://images.example.com/new.jpg', publicId: '', alt: 'New' } }, imageOnly);
    expect(updated.image.url).toBe('https://images.example.com/new.jpg');
    const reloaded = await MenuItem.findById(item._id).lean();
    expect(reloaded.image.url).toBe('https://images.example.com/new.jpg');
    expect(reloaded.name).toBe('Original Meal');
  });

  it('image manager can change gallery', async () => {
    const item = await seedItem();
    const updated = await updateAdminMenuItem(String(item._id), { gallery: [{ url: 'https://images.example.com/g2.jpg', publicId: '', alt: 'G2' }] }, imageOnly);
    expect(updated.gallery).toHaveLength(1);
    expect(updated.gallery[0].url).toBe('https://images.example.com/g2.jpg');
    const reloaded = await MenuItem.findById(item._id).lean();
    expect(reloaded.gallery[0].url).toBe('https://images.example.com/g2.jpg');
  });

  it('image manager without menu-item update permission cannot change price/name and does not partially save', async () => {
    const item = await seedItem();
    await expect(
      updateAdminMenuItem(String(item._id), { name: 'Hacked', price: 1 }, imageOnly),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
    const reloaded = await MenuItem.findById(item._id).lean();
    expect(reloaded.name).toBe('Original Meal');
    expect(reloaded.price).toBe(5000);
  });

  it('image manager cannot mix image change with unauthorized field change (no partial save)', async () => {
    const item = await seedItem();
    await expect(
      updateAdminMenuItem(String(item._id), { image: { url: 'https://images.example.com/new.jpg', publicId: '', alt: 'New' }, name: 'Hacked' }, imageOnly),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
    const reloaded = await MenuItem.findById(item._id).lean();
    expect(reloaded.name).toBe('Original Meal');
    expect(reloaded.image.url).toBe('https://images.example.com/original.jpg');
  });
});
