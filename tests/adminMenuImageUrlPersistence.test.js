import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import MenuCategory from '../src/models/MenuCategory.js';
import MenuItem from '../src/models/MenuItem.js';
import { adminMenuItemUpdateSchema } from '../src/validators/adminMenu.validator.js';
import { updateAdminMenuItem } from '../src/services/adminMenu.service.js';
import { PERMISSIONS } from '../src/config/permissions.js';
import { ROLES } from '../src/config/constants.js';
import { clearDatabase, startTestDatabase, stopTestDatabase } from './helpers/db.js';

describe('manual menu image URL persistence', () => {
  beforeAll(async () => {
    await startTestDatabase();
  });

  afterAll(async () => {
    await stopTestDatabase();
  });

  it('saves a manual HTTPS image URL through the existing admin menu update path and keeps it after reload', async () => {
    await clearDatabase();
    const category = await MenuCategory.create({ name: 'Meals', slug: 'meals', sortOrder: 1, kind: 'food' });
    const item = await MenuItem.create({
      name: 'Test Meal',
      slug: 'test-meal',
      description: 'desc',
      category: category._id,
      price: 5000,
      currency: 'RWF',
      isAvailable: true,
      image: { url: '', publicId: '', alt: '' },
      gallery: [],
      dataSource: 'admin',
    });

    const input = adminMenuItemUpdateSchema.parse({
      image: { url: 'https://images.example.com/menu/test-meal.jpg', alt: 'Test meal photo' },
      note: 'Set manual image URL',
    });

    const actor = {
      id: new mongoose.Types.ObjectId().toString(),
      role: ROLES.ADMIN,
      permissions: [PERMISSIONS.MENU_ITEMS_UPDATE, PERMISSIONS.MENU_IMAGES_MANAGE],
    };
    const updated = await updateAdminMenuItem(String(item._id), input, actor);
    expect(updated.image.url).toBe('https://images.example.com/menu/test-meal.jpg');
    expect(updated.image.publicId).toBe('');
    expect(updated.image.alt).toBe('Test meal photo');

    const reloaded = await MenuItem.findById(item._id).lean();
    expect(reloaded.image.url).toBe('https://images.example.com/menu/test-meal.jpg');
    expect(reloaded.image.publicId).toBe('');
    expect(reloaded.image.alt).toBe('Test meal photo');
  });
});
