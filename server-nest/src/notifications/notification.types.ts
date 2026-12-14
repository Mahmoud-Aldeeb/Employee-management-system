export enum NotificationType {
  LEAVE_REQUESTED = 'LEAVE_REQUESTED',
  LEAVE_DECIDED = 'LEAVE_DECIDED',
  LEAVE_REMINDER = 'LEAVE_REMINDER',
  LEAVE_WITHDRAWN = 'LEAVE_WITHDRAWN',
  LEAVE_CANCELLATION_REQUESTED = 'LEAVE_CANCELLATION_REQUESTED',
  LEAVE_CANCELLATION_DECIDED = 'LEAVE_CANCELLATION_DECIDED',
  PAYSLIP_ISSUED = 'PAYSLIP_ISSUED',
  ATTENDANCE_REMINDER = 'ATTENDANCE_REMINDER',
  AUTO_CHECK_OUT = 'AUTO_CHECK_OUT',
  CORRECTION_REQUESTED = 'CORRECTION_REQUESTED',
  CORRECTION_DECIDED = 'CORRECTION_DECIDED',
}

export interface NotificationContent {
  type: NotificationType;
  title: string;
  message: string;
  link: string;
}

export interface NotificationView extends NotificationContent {
  id: string;
  readAt: Date | null;
  createdAt: Date;
}

export interface NotificationPage {
  data: NotificationView[];
  nextCursor: string | null;
  total?: number;
  unreadCount: number;
}
