/**
 * Every word the app shows in English.
 *
 * Flat keys keep the Arabic file a mirror of this one: `ar.ts` is typed as
 * `Record<MessageKey, string>`, so a missing translation is a compile error.
 */
export const en = {
  // The shell: brand, navigation and the language switch.
  'app.brand': 'Employee MS',
  'app.brandSubtitle': 'Management System',
  'app.navigation': 'Navigation',
  'app.logout': 'Log out',
  'app.role.admin': 'Administrator',
  'app.role.employee': 'Employee',
  'app.openMenu': 'Open menu',
  'app.closeMenu': 'Close menu',
  'nav.dashboard': 'Dashboard',
  'nav.employees': 'Employees',
  'nav.analytics': 'Analytics',
  'nav.auditLog': 'Audit Log',
  'nav.corrections': 'Corrections',
  'nav.attendance': 'Attendance',
  'nav.leave': 'Leave',
  'nav.teamCalendar': 'Team Calendar',
  'nav.payslips': 'Payslips',
  'nav.settings': 'Settings',
  'language.switchTo': 'Switch to {language}',

  // Attendance page frame.
  'attendance.title': 'Attendance',
  'attendance.subtitle': 'Track your work hours and daily check-ins',
  'attendance.requestCorrection': 'Request correction',
  'attendance.exportCsv': 'Export CSV',
  'attendance.view.table': 'Table',
  'attendance.view.calendar': 'Calendar',
  'attendance.sections': 'Attendance sections',
  'attendance.tab.attendance': 'Attendance',
  'attendance.tab.corrections': 'My corrections',
  'attendance.tab.approvals': 'Needs my approval',
  'attendance.deleted':
    'You can no longer clock in or out because your employee records have been marked as deleted.',
  'attendance.noProfile':
    'Administrator accounts do not have an employee profile, so there is no attendance to show.',
  'attendance.loadFailed': 'Failed to load attendance',
  'attendance.exportEmpty': 'No attendance records to export',
  'attendance.exportFilename': 'attendance_history',

  // The four numbers above the history.
  'stats.present': 'Days Present',
  'stats.late': 'Late Arrivals',
  'stats.absent': 'Days Absent',
  'stats.average': 'Avg. Work Hrs',
  'stats.hoursValue': '{value} Hrs',

  // The check-in card.
  'clock.checkedIn': 'You are checked in',
  'clock.notCheckedIn': "You haven't checked in today",
  'clock.since': 'Since {time}',
  'clock.startDay': 'Start your work day',
  'clock.hintOut': 'Your location is also recorded when you clock out.',
  'clock.hintIn': 'Clock in from {places}. Your browser will ask to share your location.',
  'clock.in': 'Clock In',
  'clock.out': 'Clock Out',
  'clock.locating': 'Getting your location…',
  'clock.submitting': 'Processing...',
  'clock.completed': 'Work Day Completed',
  'clock.completedBody': 'Great job! See you tomorrow.',

  // The history table.
  'history.title': 'Recent Activity',
  'history.date': 'Date',
  'history.checkIn': 'Check In',
  'history.checkOut': 'Check Out',
  'history.workingHours': 'Working Hours',
  'history.dayType': 'Day Type',
  'history.location': 'Location',
  'history.status': 'Status',
  'history.actions': 'Actions',
  'history.empty': 'No records found',
  'history.correct': 'Correct',
  'history.correctFor': 'Request a correction for {day}',
  'history.in': 'In: {value}',
  'history.out': 'Out: {value}',
  'history.autoClosed': 'Auto-closed',
  'history.corrected': 'Corrected',
  'history.locationFlagged': 'Location flagged',
  'history.flag.IMPOSSIBLE_JUMP':
    'The reading would need impossible travel from the previous one',
  'history.flag.SUSPICIOUS_ACCURACY': 'The reported accuracy is not possible for a real device',
  'history.flag.FUTURE_TIMESTAMP': 'The reading is dated in the future',

  // Record statuses, as the server names them. The badge keeps the raw code in
  // English because that is what the screens have always shown.
  'status.badge.PRESENT': 'PRESENT',
  'status.badge.LATE': 'LATE',
  'status.badge.ABSENT': 'ABSENT',
  'status.badge.PENDING': 'PENDING',
  'status.badge.APPROVED': 'APPROVED',
  'status.badge.REJECTED': 'REJECTED',
  'status.badge.CANCELLED': 'CANCELLED',
  'status.PRESENT': 'Present',
  'status.LATE': 'Late',
  'status.ABSENT': 'Absent',

  // How long a day counted as.
  'dayType.full': 'Full Day',
  'dayType.threeQuarter': 'Three Quarter Day',
  'dayType.half': 'Half Day',
  'dayType.short': 'Short Day',
  'dayType.inProgress': 'In Progress',
  'hours.hm': '{hours}h {minutes}m',
  'hours.ongoing': '{value} (ongoing)',

  // Where a check-in happened.
  'location.notVerified': 'Not verified',
  'location.workplace': 'work location',
  'location.away': 'Away from {place}{distance}',

  // The four reasons a correction can give.
  'correction.type.MISSING_CHECK_OUT': 'Forgot to clock out',
  'correction.type.MISSING_CHECK_IN': 'Forgot to clock in',
  'correction.type.WRONG_TIME': 'Wrong time',
  'correction.type.LOCATION_FAILED': 'Location problem',

  // The list of the employee's own corrections.
  'corrections.day': 'Day',
  'corrections.whatHappened': 'What happened',
  'corrections.requested': 'Requested',
  'proposal.in': 'In {value}',
  'proposal.out': 'Out {value}',
  'corrections.reason': 'Reason',
  'corrections.status': 'Status',
  'corrections.track': 'Track',
  'corrections.empty': 'No correction requests yet',

  // The dialog that asks for a correction.
  'correctionForm.title': 'Request a correction',
  'correctionForm.subtitle': 'Your manager reviews it before attendance changes',
  'correctionForm.day': 'Day',
  'correctionForm.type': 'What happened?',
  'correctionForm.arrivedAt': 'Arrived at',
  'correctionForm.arrivedAtOptional': 'Arrived at (optional)',
  'correctionForm.leftAt': 'Left at',
  'correctionForm.leftAtOptional': 'Left at (optional)',
  'correctionForm.cairoTime': 'Times are in Cairo time.',
  'correctionForm.reason': 'Reason',
  'correctionForm.reasonPlaceholder': 'Briefly explain what went wrong...',
  'correctionForm.evidence': 'Link that backs it up (optional)',
  'correctionForm.cancel': 'Cancel',
  'correctionForm.send': 'Send request',
  'correctionForm.sending': 'Sending...',
  'correctionForm.sent': 'Correction requested',
  'correctionForm.applied': 'Correction applied',
  'correctionForm.error.selectDay': 'Select the day to correct',
  'correctionForm.error.explain': 'Please explain what happened',
  'correctionForm.error.tooLong': 'Use 500 characters or fewer',
  'correctionForm.error.link': 'Enter a link that starts with http:// or https://',
  'correctionForm.error.window': 'Pick a day from the last 14 days',
  'correctionForm.error.weekend': 'That day is a weekend',
  'correctionForm.error.arrival': 'Enter the time you arrived',
  'correctionForm.error.departure': 'Enter the time you left',
  'correctionForm.error.change': 'Enter the time you want to change',
  'correctionForm.error.order': 'The check-out must be after the check-in',
  'correctionRoute.manager': '{name} will review this request.',
  'correctionRoute.admin': 'You have no manager, so an administrator will review this request.',
  'correctionRoute.none':
    'Your manager is not available right now. Ask an admin to update your reporting line.',

  // Following one correction through its approvals.
  'tracking.title': 'Track correction',
  'tracking.requested': 'Requested: {value}',
  'tracking.openLink': 'Open the link they attached',
  'tracking.before': 'Before',
  'tracking.after': 'After',
  'snapshot.noRecord': 'No record',
  'snapshot.closedAutomatically': ' (closed automatically)',

  // The corrections waiting for this person to decide.
  'approvals.employee': 'Employee',
  'approvals.unknownEmployee': 'Unknown employee',
  'approvals.actions': 'Actions',
  'approvals.empty': 'Nothing is waiting for you',
  'approvals.approveFor': 'Approve correction for {name}',
  'approvals.rejectFor': 'Reject correction for {name}',
  'approvals.approved': 'Correction approved',
  'approvals.rejected': 'Correction rejected',
  'approvalDetail.waiting': 'Waiting for {name}',
  'approvalDetail.rejectedBy': 'Rejected by {name}',
  'approvalDetail.auto': 'Approved automatically',

  // The approval timeline.
  'timeline.label': 'Approval progress',
  'timeline.submitted': 'Request submitted',
  'timeline.recordedAutomatically': 'Recorded automatically',
  'timeline.noManager': 'There is no manager above, so no approval was needed.',
  'timeline.state.approved': 'Approved',
  'timeline.state.rejected': 'Rejected',
  'timeline.state.waiting': 'Waiting for a decision',
  'timeline.state.upcoming': 'Not reached yet',
  'timeline.state.skipped': 'Not needed',
  'timeline.final.APPROVED.title': 'Approved and recorded',
  'timeline.final.APPROVED.subtitle': 'The leave is recorded and shows on the team calendar.',
  'timeline.final.REJECTED.title': 'Request closed',
  'timeline.final.REJECTED.subtitle': 'It was rejected, so nothing was recorded.',
  'timeline.final.PENDING.title': 'Final decision',
  'timeline.final.PENDING.subtitle': 'Pending until every manager approves.',
  'timeline.final.CANCELLED.title': 'Cancelled',
  'timeline.final.CANCELLED.subtitle':
    'The leave no longer counts, so its days are back in the balance.',
  'timeline.note': 'Note: {note}',

  // Rejecting a request.
  'reject.title': 'Reject request',
  'reject.reason': 'Reason',
  'reject.placeholder': 'Tell the employee why the request cannot go ahead...',
  'reject.cancel': 'Cancel',
  'reject.submit': 'Reject request',
  'reject.error.required': 'Please give a reason',
  'reject.error.tooLong': 'Use 300 characters or fewer',

  // The month view of attendance.
  'calendar.title': 'Attendance Calendar',
  'calendar.previousMonth': 'Previous month',
  'calendar.nextMonth': 'Next month',

  // Small shared bits.
  'common.loadingMore': 'Loading more…',
  'common.loadFailed': 'Could not load more.',
  'common.retry': 'Retry',
  'common.loadMore': 'Load more',
  'common.endOfList': "You've reached the end",
  'common.close': 'Close',

  // Why a clock in or out did not happen.
  'clockProblem.PERMISSION_DENIED.title': 'Location access is blocked',
  'clockProblem.PERMISSION_DENIED.detail':
    'Allow location for this site in your browser settings, then try again.',
  'clockProblem.UNAVAILABLE.title': 'Your location is unavailable',
  'clockProblem.UNAVAILABLE.detail': 'Turn on GPS or Wi-Fi, then try again.',
  'clockProblem.TIMEOUT.title': 'Finding your location took too long',
  'clockProblem.TIMEOUT.detail': 'Move near a window or outdoors and try again.',
  'clockProblem.UNSUPPORTED.title': 'This browser cannot share a location',
  'clockProblem.UNSUPPORTED.detail': 'Open the app on your phone or in an up-to-date browser.',
  'clockProblem.LOCATION_REQUIRED.title': 'Location access is required',
  'clockProblem.LOCATION_LOW_ACCURACY.title': 'Your location is not precise enough',
  'clockProblem.LOCATION_STALE.title': 'Your device clock looks wrong',
  'clockProblem.OUTSIDE_WORKPLACE.title': 'You are not at a work location',
  'clockProblem.UNKNOWN.title': 'Could not record your attendance',
} as const;

export type MessageKey = keyof typeof en;
