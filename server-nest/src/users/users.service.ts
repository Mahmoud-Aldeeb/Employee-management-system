import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { ClientSession, Model, Types } from 'mongoose';
import { User } from './schemas/user.schema.js';
import { Role } from '../common/enums/role.enum.js';
import type { AdminPermission } from '../common/enums/admin-permission.enum.js';
import { demoScope } from '../demo/demo.constants.js';

type NewUser = Pick<User, 'email' | 'password' | 'role'> &
  Partial<
    Pick<User, 'invitedAt' | 'permissions' | 'isOwnerAdmin' | 'employeeId'>
  >;
type UserChanges = Partial<
  Pick<
    User,
    | 'email'
    | 'password'
    | 'role'
    | 'invitedAt'
    | 'permissions'
    | 'isOwnerAdmin'
    | 'employeeId'
  >
>;

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<User>,
  ) {}

  async create(data: NewUser, session?: ClientSession) {
    const [user] = await this.userModel.create([data], { session });
    return user;
  }

  updateById(id: string, changes: UserChanges, session?: ClientSession) {
    return this.userModel.updateOne({ _id: id }, changes, { session }).exec();
  }

  findById(id: string) {
    return this.userModel.findById(id).exec();
  }
  findByEmail(email: string) {
    return this.userModel.findOne({ email }).exec();
  }

  findByEmailWithPassword(email: string) {
    return this.userModel.findOne({ email }).select('+password').exec();
  }

  findByIdWithPassword(id: string) {
    return this.userModel.findById(id).select('+password').exec();
  }

  findAdmins() {
    return this.userModel
      .find({ role: Role.ADMIN })
      .select('email')
      .lean()
      .exec();
  }

  countAdmins() {
    return this.userModel.countDocuments({ role: Role.ADMIN }).exec();
  }

  findOwnerAdmin() {
    return this.userModel.findOne({ role: Role.ADMIN, isOwnerAdmin: true }).exec();
  }

  findOldestAdmin() {
    return this.userModel
      .findOne({ role: Role.ADMIN })
      .sort({ createdAt: 1, _id: 1 })
      .exec();
  }

  /**
   * Admin accounts of the viewer's own company. Without a viewer it lists both
   * companies, which only the backfill migration does.
   */
  listAdmins(viewerEmail?: string) {
    const company = viewerEmail ? { email: demoScope(viewerEmail).email } : {};

    return this.userModel
      .find({ role: Role.ADMIN, ...company })
      .sort({ createdAt: 1, _id: 1 })
      .lean()
      .exec();
  }

  /**
   * One admin account, only when it belongs to the viewer's company: an id from
   * the other company is not found, so no route can reach across.
   */
  findAdmin(id: string, viewerEmail: string) {
    return this.userModel
      .findOne({
        _id: id,
        role: Role.ADMIN,
        email: demoScope(viewerEmail).email,
      })
      .exec();
  }

  findByEmployeeId(employeeId: string | Types.ObjectId) {
    return this.userModel.findOne({ employeeId }).exec();
  }

  setPermissions(id: string, permissions: AdminPermission[]) {
    return this.userModel.updateOne({ _id: id }, { permissions }).exec();
  }

  setOwner(id: string) {
    return this.userModel.updateOne({ _id: id }, { isOwnerAdmin: true }).exec();
  }

  setEmployee(id: string, employeeId: string | null) {
    return this.userModel
      .updateOne({ _id: id }, { employeeId: employeeId ?? null })
      .exec();
  }

  /**
   * Writes the deactivation flag to the employee's own account and to any admin
   * account linked to the same record, so the two cannot disagree about the
   * employment state.
   */
  setAccessRevoked(
    userId: string | Types.ObjectId,
    employeeId: string | Types.ObjectId,
    accessRevoked: boolean,
    session?: ClientSession,
  ) {
    return this.userModel
      .updateMany(
        { $or: [{ _id: userId }, { employeeId }] },
        { accessRevoked },
        { session },
      )
      .exec();
  }

  updatePassword(id: string, hashedPassword: string) {
    return this.userModel
      .updateOne({ _id: id }, { password: hashedPassword, invitedAt: null })
      .exec();
  }

  findByEmailIgnoringCase(email: string) {
    return this.userModel
      .findOne({ email })
      .collation({ locale: 'en', strength: 2 })
      .exec();
  }
}
