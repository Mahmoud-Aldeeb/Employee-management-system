import { CreateHolidayDto } from './create-holiday.dto.js';

/** A holiday is replaced whole: the same fields the create form sends. */
export class UpdateHolidayDto extends CreateHolidayDto {}
