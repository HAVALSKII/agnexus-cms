import { MediaController } from './media.controller';
import { MediaService } from './media.service';

describe('MediaController', () => {
  let controller: MediaController;

  const mediaService = {
    findAll: jest.fn(),
    findOne: jest.fn(),
    getFile: jest.fn(),
    upload: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
  };

  const user = {
    id: 'user-id',
    email: 'admin@example.com',
    displayName: 'Test Admin',
    roles: ['ADMIN'],
    permissions: ['media.read', 'media.upload', 'media.delete'],
  };

  beforeEach(() => {
    jest.clearAllMocks();

    controller = new MediaController(mediaService as unknown as MediaService);
  });

  it('passes query to findAll', async () => {
    const query = { page: 1, limit: 20 };

    mediaService.findAll.mockResolvedValue({ items: [] });

    await expect(controller.findAll(query as never)).resolves.toEqual({
      items: [],
    });

    expect(mediaService.findAll).toHaveBeenCalledWith(query);
  });

  it('passes ID to findOne', async () => {
    mediaService.findOne.mockResolvedValue({ id: 'media-id' });

    await expect(controller.findOne('media-id')).resolves.toEqual({
      id: 'media-id',
    });

    expect(mediaService.findOne).toHaveBeenCalledWith('media-id');
  });

  it('passes file and user ID to upload', async () => {
    const file = {
      originalname: 'test.png',
      mimetype: 'image/png',
    } as Express.Multer.File;

    mediaService.upload.mockResolvedValue({ id: 'media-id' });

    await expect(controller.upload(file, user)).resolves.toEqual({
      id: 'media-id',
    });

    expect(mediaService.upload).toHaveBeenCalledWith(file, user.id);
  });

  it('passes ID, DTO and user ID to update', async () => {
    const dto = { altText: 'Image description' };

    mediaService.update.mockResolvedValue({ id: 'media-id' });

    await expect(controller.update('media-id', dto, user)).resolves.toEqual({
      id: 'media-id',
    });

    expect(mediaService.update).toHaveBeenCalledWith('media-id', dto, user.id);
  });

  it('passes ID and user ID to remove', async () => {
    mediaService.remove.mockResolvedValue({ success: true });

    await expect(controller.remove('media-id', user)).resolves.toEqual({
      success: true,
    });

    expect(mediaService.remove).toHaveBeenCalledWith('media-id', user.id);
  });
});
