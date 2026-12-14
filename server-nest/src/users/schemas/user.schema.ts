import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import mongoose, { HydratedDocument } from 'mongoose';
import {
  ADMIN_PERMISSIONS,
  AdminPermission,
} from '../../common/enums/admin-permission.enum.js';
import { Role } from '../../common/enums/role.enum.js';

export type UserDocument = HydratedDocument<User>;

@Schema({ timestamps: true })
export class User {
  @Prop({ required: true, unique: true })
  email!: string;

  @Prop({ required: true, select: false })
  password!: string;

  @Prop({ type: String, enum: Role, default: Role.EMPLOYEE })
  role!: Role;

  @Prop({ type: Date, default: null })
  invitedAt!: Date | null;

  @Prop({ type: [String], enum: [...ADMIN_PERMISSIONS], default: [] })
  permissions!: AdminPermission[];

  @Prop({ type: Boolean, default: false })
  isOwnerAdmin!: boolean;

  @Prop({
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    default: null,
    index: true,
  })
  employeeId!: mongoose.Types.ObjectId | null;

  createdAt!: Date;
}

export const UserSchema = SchemaFactory.createForClass(User);
