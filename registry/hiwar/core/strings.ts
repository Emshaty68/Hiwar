import { type FormatOptions, formatFileSize, formatNumber, pluralCategory } from './format';
import type { Locale } from './types';

/**
 * UI strings for Hiwar's components in Arabic and English (docs/ARCHITECTURE.md §1).
 * No i18n library: two locales and a few dozen strings don't need one (AUDIT §5).
 * Counts use CLDR plural rules (Arabic has six forms) and numbers follow the
 * numbering system (D7). Apps can override any string through `overrides`.
 */
export interface HiwarStrings {
  // Composer
  composerPlaceholder: string;
  send: string;
  stop: string;
  attach: string;
  removeAttachment: string;
  /** Accessible name of the list of files waiting to be sent (T4.2). */
  attachments: string;
  /** Shown on a file whose type the Composer does not take. */
  unsupportedFileType: string;
  enterToSend: string;
  // Messages
  copy: string;
  copied: string;
  retry: string;
  edit: string;
  /** Accessible name of the box where a user message is edited (T4.1). */
  editMessage: string;
  stopped: string;
  errorGeneric: string;
  jumpToLatest: string;
  /** Announced once in a polite live region when a reply finishes (AUDIT M11). */
  replyFinished: string;
  /** Name shown above assistant replies, unless the app gives its own. */
  assistant: string;
  /** Read by screen readers before the user's own messages, which have no visible name. */
  you: string;
  /** Shown while a reply waits for its first words. */
  replying: string;
  /** Accessible name of the scrolling conversation. */
  conversation: string;
  // Tool calls
  toolRunning: string;
  toolDone: string;
  toolFailed: string;
  toolInput: string;
  toolOutput: string;
  waitingForResult: string;
  // Approvals
  approvalNeeded: string;
  approve: string;
  reject: string;
  approved: string;
  rejected: string;
  rejectReason: string;
  /** Before the person's reason on a card they rejected: "Reason: wrong city". */
  reasonLabel: string;
  nothingSentUntilApproved: string;
  /** Under the Composer while an approval request waits and Send is held (T5.1). */
  answerApprovalFirst: string;
  // Code blocks (fed to Streamdown's `translations` in T1.4)
  copyCode: string;
  // External link dialog (spike A5) and blocked images (spike A4)
  openExternalLink: string;
  externalLinkWarning: string;
  openLink: string;
  copyLink: string;
  cancel: string;
  imageBlocked: string;
  /** After the text of a link the sanitizer removed (T5.1): "see here (link blocked)". */
  linkBlocked: string;
  // Citations
  openSource: string;
  /** e.g. "3 sources" / "3 مصادر" */
  sources(count: number): string;
  /** Accessible name of a citation marker, e.g. "Source 1" / "المصدر 1". */
  source(index: number): string;
  /** e.g. "File too large · max 10 MB" / "الملف كبير جدًا · الحد 10 ميغابايت" */
  fileTooLarge(maxBytes: number): string;
  /** e.g. "Too many files · max 5" / "عدد الملفات كبير · الحد 5" */
  tooManyFiles(maxFiles: number): string;
}

type PluralForms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };
type PlainStrings = { [K in keyof HiwarStrings as HiwarStrings[K] extends string ? K : never]: string };

interface Messages {
  plain: PlainStrings;
  sources: PluralForms;
  source: string;
  fileTooLarge: string;
  tooManyFiles: string;
}

const messages: Record<Locale, Messages> = {
  ar: {
    plain: {
      composerPlaceholder: 'اسأل عن أي شيء…',
      send: 'إرسال',
      stop: 'إيقاف',
      attach: 'إرفاق ملف',
      removeAttachment: 'إزالة المرفق',
      attachments: 'المرفقات',
      unsupportedFileType: 'نوع الملف غير مدعوم',
      enterToSend: 'اضغط Enter للإرسال · Shift+Enter لسطر جديد',
      copy: 'نسخ',
      copied: 'تم النسخ',
      retry: 'إعادة المحاولة',
      edit: 'تعديل',
      editMessage: 'تعديل رسالتك',
      stopped: 'توقف الرد',
      errorGeneric: 'حدث خطأ أثناء الرد.',
      jumpToLatest: 'الانتقال إلى الأحدث',
      replyFinished: 'اكتمل الرد',
      assistant: 'المساعد',
      you: 'أنت',
      replying: 'جارٍ كتابة الرد…',
      conversation: 'المحادثة',
      toolRunning: 'جارٍ التنفيذ',
      toolDone: 'اكتمل',
      toolFailed: 'فشل',
      toolInput: 'المدخلات',
      toolOutput: 'النتيجة',
      waitingForResult: 'بانتظار النتيجة…',
      approvalNeeded: 'مطلوب موافقتك',
      approve: 'موافقة',
      reject: 'رفض',
      approved: 'تمت الموافقة',
      rejected: 'مرفوض',
      rejectReason: 'سبب الرفض (اختياري)',
      reasonLabel: 'السبب:',
      nothingSentUntilApproved: 'لن يُرسل شيء قبل موافقتك.',
      answerApprovalFirst: 'أجب عن طلب الموافقة أولًا',
      copyCode: 'نسخ الكود',
      openExternalLink: 'فتح رابط خارجي؟',
      externalLinkWarning: 'أنت على وشك زيارة موقع خارجي.',
      openLink: 'فتح الرابط',
      copyLink: 'نسخ الرابط',
      cancel: 'إلغاء',
      imageBlocked: 'تم حظر صورة خارجية',
      linkBlocked: 'رابط محجوب',
      openSource: 'افتح المصدر',
    },
    sources: {
      zero: 'لا توجد مصادر',
      one: 'مصدر واحد',
      two: 'مصدران',
      few: '{n} مصادر',
      many: '{n} مصدرًا',
      other: '{n} مصدر',
    },
    source: 'المصدر {n}',
    fileTooLarge: 'الملف كبير جدًا · الحد {size}',
    tooManyFiles: 'عدد الملفات كبير · الحد {n}',
  },
  en: {
    plain: {
      composerPlaceholder: 'Ask anything…',
      send: 'Send',
      stop: 'Stop',
      attach: 'Attach a file',
      removeAttachment: 'Remove attachment',
      attachments: 'Attachments',
      unsupportedFileType: 'File type not supported',
      enterToSend: 'Enter to send · Shift+Enter for a new line',
      copy: 'Copy',
      copied: 'Copied',
      retry: 'Retry',
      edit: 'Edit',
      editMessage: 'Edit your message',
      stopped: 'Reply stopped',
      errorGeneric: 'Something went wrong with this reply.',
      jumpToLatest: 'Jump to latest',
      replyFinished: 'Reply finished',
      assistant: 'Assistant',
      you: 'You',
      replying: 'Writing a reply…',
      conversation: 'Conversation',
      toolRunning: 'Running',
      toolDone: 'Done',
      toolFailed: 'Failed',
      toolInput: 'Input',
      toolOutput: 'Result',
      waitingForResult: 'Waiting for result…',
      approvalNeeded: 'Approval needed',
      approve: 'Approve',
      reject: 'Reject',
      approved: 'Approved',
      rejected: 'Rejected',
      rejectReason: 'Reason for rejecting (optional)',
      reasonLabel: 'Reason:',
      nothingSentUntilApproved: 'Nothing is sent until you approve.',
      answerApprovalFirst: 'Answer the approval request first',
      copyCode: 'Copy code',
      openExternalLink: 'Open external link?',
      externalLinkWarning: "You're about to visit an external website.",
      openLink: 'Open link',
      copyLink: 'Copy link',
      cancel: 'Cancel',
      imageBlocked: 'External image blocked',
      linkBlocked: 'link blocked',
      openSource: 'Open source',
    },
    sources: {
      one: '{n} source',
      other: '{n} sources',
    },
    source: 'Source {n}',
    fileTooLarge: 'File too large · max {size}',
    tooManyFiles: 'Too many files · max {n}',
  },
};

export interface CreateStringsOptions extends FormatOptions {
  overrides?: Partial<HiwarStrings>;
}

export function createStrings(locale: Locale, options: CreateStringsOptions = {}): HiwarStrings {
  const { overrides, ...format } = options;
  const m = messages[locale];
  const n = (count: number) => formatNumber(locale, count, format);

  return {
    ...m.plain,
    sources: (count) => (m.sources[pluralCategory(locale, count)] ?? m.sources.other).replace('{n}', n(count)),
    source: (index) => m.source.replace('{n}', n(index)),
    fileTooLarge: (maxBytes) => m.fileTooLarge.replace('{size}', formatFileSize(locale, maxBytes, format)),
    tooManyFiles: (maxFiles) => m.tooManyFiles.replace('{n}', n(maxFiles)),
    ...overrides,
  };
}
