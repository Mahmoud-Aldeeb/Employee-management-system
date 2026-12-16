import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import mongoose, { type HydratedDocument } from 'mongoose';
import { AttendanceStatus } from '../../common/enums/attendance-status.enum.js';
import { DayType } from '../../common/enums/day-type.enum.js';
import { LocationFlag } from '../../common/enums/location-flag.enum.js';
import { LocationStatus } from '../../common/enums/location-status.enum.js';

export type AttendanceDocument = HydratedDocument<Attendance>;

@Schema({ _id: false })
export class LocationProof {
  @Prop({ type: String, enum: LocationStatus, required: true })
  status!: LocationStatus;

  @Prop({ type: String, default: null })
  workplaceName!: string | null;

  @Prop({ type: Number, default: null })
  distanceMeters!: number | null;

  @Prop({ type: Number, default: null })
  accuracyMeters!: number | null;

  // Rounded to two decimals, about a kilometre: enough to compare two readings
  // without keeping where the employee actually was.
  @Prop({ type: Number, default: null })
  latitude!: number | null;

  @Prop({ type: Number, default: null })
  longitude!: number | null;
}

export const LocationProofSchema = SchemaFactory.createForClass(LocationProof);

@Schema({ timestamps: true })
export class Attendance {
  @Prop({
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    required: true,
  })
  employeeId!: mongoose.Types.ObjectId;

  @Prop({ type: Date, required: true })
  date!: Date;

  @Prop({ type: Date, default: null })
  checkIn!: Date | null;

  @Prop({ type: Date, default: null })
  checkOut!: Date | null;

  @Prop({
    type: String,
    enum: AttendanceStatus,
    default: AttendanceStatus.PRESENT,
  })
  status!: AttendanceStatus;

  @Prop({ type: Number, default: null })
  workingHours!: number | null;

  @Prop({
    type: String,
    enum: [...Object.values(DayType), null],
    default: null,
  })
  dayType!: DayType | null;

  @Prop({ type: LocationProofSchema, default: null })
  checkInLocation!: LocationProof | null;

  @Prop({ type: LocationProofSchema, default: null })
  checkOutLocation!: LocationProof | null;

  // Why the recorded reading cannot be true. Observation only: the clock-in was
  // accepted and stays accepted.
  @Prop({
    type: String,
    enum: [...Object.values(LocationFlag), null],
    default: null,
  })
  locationFlag!: LocationFlag | null;

  @Prop({ type: Boolean, default: false })
  autoClosed!: boolean;

  @Prop({ type: Boolean, default: false })
  corrected!: boolean;
}

export const AttendanceSchema = SchemaFactory.createForClass(Attendance);
AttendanceSchema.index({ employeeId: 1, date: 1 }, { unique: true });
// A payroll run reads one month of attendance across every employee at once.
AttendanceSchema.index({ date: 1 });
