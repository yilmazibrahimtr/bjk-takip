(function (root) {
  'use strict';

  const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const pad = number => String(number).padStart(2, '0');

  function daysInMonth(year, month) {
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    return [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  }

  function parse(value) {
    const match = /^(\d{4,10})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(value);
    if (!match) return null;
    const [, year, month = '', day = ''] = match;
    if (+year < 1 || (month && (+month < 1 || +month > 12)) ||
        (day && (+day < 1 || +day > daysInMonth(+year, +month)))) return null;
    return { year, month, day };
  }

  function fromFields(year, month, day) {
    year = year.trim();
    if (!year && !month && !day) return '';
    if (!/^\d{4,10}$/.test(year)) throw Error('Yılı en az dört rakamla gir.');
    if (day && !month) throw Error('Gün seçmek için önce ayı seç.');
    const value = [year, month, day].filter(Boolean).join('-');
    if (!parse(value)) throw Error('Geçerli bir tarih gir.');
    return value;
  }

  function firstAndLast(value) {
    const date = parse(value);
    if (!date) return null;
    const { year, month, day } = date;
    const numericYear = Number(year);
    if (day) {
      const exact = numericYear * 10000 + Number(month) * 100 + Number(day);
      return [exact, exact];
    }
    if (month) {
      const prefix = numericYear * 10000 + Number(month) * 100;
      return [prefix + 1, prefix + daysInMonth(numericYear, Number(month))];
    }
    return [numericYear * 10000 + 101, numericYear * 10000 + 1231];
  }

  function isBefore(end, start) {
    const first = firstAndLast(start);
    const last = firstAndLast(end);
    return Boolean(first && last && last[1] < first[0]);
  }

  function sortKey(value) { return firstAndLast(value)?.[0] ?? 0; }

  function format(value) {
    const date = parse(value);
    if (!date) return 'Tarih belirtilmedi';
    if (date.day) return `${date.day}.${date.month}.${date.year}`;
    if (date.month) return `${MONTHS[Number(date.month) - 1]} ${date.year}`;
    return date.year;
  }

  root.TAMGA ||= {};
  root.TAMGA.seyirDates = { MONTHS, pad, parse, fromFields, isBefore, sortKey, format };
})(globalThis);
