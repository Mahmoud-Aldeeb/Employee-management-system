import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import {
  createdAtOf,
  cursorClause,
  pageSort,
  slicePage,
} from '../common/pagination/cursor.js';
import { allOf } from '../common/pagination/mongo-filter.js';
import type { ListNotificationsQueryDto } from './dto/list-notifications-query.dto.js';
import type { NotificationPage } from './notification.types.js';
import { Notification } from './schemas/notification.schema.js';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectModel(Notification.name)
    private readonly notificationModel: Model<Notification>,
  ) {}

  async list(
    userId: string,
    query: ListNotificationsQueryDto,
  ): Promise<NotificationPage> {
    const scope = { userId, ...(query.unread ? { readAt: null } : {}) };

    const [found, total, unreadCount] = await Promise.all([
      this.notificationModel
        .find(allOf(scope, cursorClause('createdAt', query.cursor)))
        .sort(pageSort('createdAt'))
        .limit(query.limit + 1)
        .lean()
        .exec(),
      query.cursor
        ? Promise.resolve(undefined)
        : this.notificationModel.countDocuments(scope).exec(),
      this.countUnread(userId),
    ]);
    const { rows, nextCursor } = slicePage(found, query.limit, createdAtOf);

    return {
      data: rows.map((row) => ({
        id: String(row._id),
        type: row.type,
        title: row.title,
        message: row.message,
        link: row.link,
        readAt: row.readAt,
        createdAt: row.createdAt,
      })),
      nextCursor,
      ...(total === undefined ? {} : { total }),
      unreadCount,
    };
  }

  async unreadCount(userId: string) {
    return { count: await this.countUnread(userId) };
  }

  async markRead(userId: string, id: string) {
    const result = await this.notificationModel
      .updateOne(
        { _id: id, userId, readAt: null },
        { $set: { readAt: new Date() } },
      )
      .exec();

    if (result.matchedCount === 0) {
      const owned = await this.notificationModel.exists({ _id: id, userId });
      if (!owned) throw new NotFoundException('Notification not found');
    }

    return { success: true };
  }

  async markAllRead(userId: string) {
    const result = await this.notificationModel
      .updateMany({ userId, readAt: null }, { $set: { readAt: new Date() } })
      .exec();

    return { success: true, updated: result.modifiedCount };
  }

  private countUnread(userId: string) {
    return this.notificationModel
      .countDocuments({ userId, readAt: null })
      .exec();
  }
}
