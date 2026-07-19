/**
 * All user-facing strings live here so a second locale can be added
 * later by swapping this module. v1 ships Arabic only.
 */
export const t = {
  appName: 'Linkmisr Safety',
  appTagline: 'الفحص الدوري ومخزن مهمات الوقاية',

  common: {
    save: 'حفظ',
    cancel: 'إلغاء',
    edit: 'تعديل',
    add: 'إضافة',
    delete: 'حذف',
    deactivate: 'إيقاف',
    activate: 'تفعيل',
    search: 'بحث…',
    loading: 'جارٍ التحميل…',
    saving: 'جارٍ الحفظ…',
    noData: 'لا توجد بيانات',
    error: 'حدث خطأ',
    retry: 'إعادة المحاولة',
    confirm: 'تأكيد',
    print: 'طباعة',
    back: 'رجوع',
    all: 'الكل',
    active: 'مفعل',
    inactive: 'موقوف',
    note: 'ملاحظة',
    notePlaceholder: 'ملاحظة (اختياري)',
    required: 'هذا الحقل مطلوب',
    logout: 'تسجيل الخروج',
    close: 'إغلاق',
    date: 'التاريخ',
    quantity: 'الكمية',
    status: 'الحالة',
    name: 'الاسم',
    actions: 'إجراءات',
  },

  roles: {
    inspector: 'مفتش سلامة',
    storekeeper: 'أمين مخزن',
    admin: 'مدير النظام',
  } as Record<string, string>,

  login: {
    title: 'تسجيل الدخول',
    email: 'البريد الإلكتروني',
    password: 'كلمة المرور',
    submit: 'دخول',
    failed: 'بيانات الدخول غير صحيحة',
    inactive: 'هذا الحساب موقوف — راجع مدير النظام',
  },

  nav: {
    home: 'الرئيسية',
    scan: 'مسح',
    equipment: 'المعدات',
    stock: 'المخزن',
    more: 'المزيد',
    issue: 'صرف مهمات',
    returns: 'إرجاع مهمات',
    employees: 'الموظفون',
    ppeItems: 'أصناف المهمات',
    types: 'أنواع المعدات وقوائم الفحص',
    reports: 'التقارير',
    users: 'المستخدمون',
  },

  dashboard: {
    title: 'الرئيسية',
    overdue: 'فحوصات متأخرة',
    dueToday: 'مستحقة اليوم',
    belowMin: 'أصناف تحت الحد الأدنى',
    scanNow: 'مسح رمز QR',
    welcome: 'أهلًا،',
  },

  scan: {
    title: 'مسح رمز المعدة',
    hint: 'وجّه الكاميرا نحو رمز QR الملصق على المعدة',
    manualEntry: 'إدخال الرمز يدويًا',
    manualPlaceholder: 'اكتب رمز QR أو رقم المعدة',
    go: 'فتح',
    notFound: 'لا توجد معدة مفعلة بهذا الرمز — لم يتم تسجيل أي شيء',
    cameraError: 'تعذر تشغيل الكاميرا — تأكد من السماح بالوصول إليها',
    starting: 'جارٍ تشغيل الكاميرا…',
  },

  inspection: {
    title: 'نموذج الفحص',
    condition: 'حالة المعدة',
    pickCondition: 'اختر حالة المعدة قبل الإرسال',
    savedAt: 'وقت التسجيل',
    checklist: 'بنود الفحص',
    ok: 'سليم',
    notOk: 'غير سليم',
    na: 'لا ينطبق',
    photo: 'صورة',
    addPhoto: 'إضافة صورة',
    removePhoto: 'إزالة الصورة',
    generalNote: 'ملاحظة عامة (اختياري)',
    submit: 'إرسال الفحص',
    incomplete: 'أجب على جميع البنود قبل الإرسال',
    uploadingPhoto: 'جارٍ رفع الصورة…',
    resultPass: 'الفحص ناجح — جميع البنود سليمة',
    resultFail: 'الفحص فاشل — توجد بنود غير سليمة',
    nextDue: 'الفحص القادم',
    submitted: 'تم تسجيل الفحص بنجاح',
    backToHome: 'العودة للرئيسية',
    scanAnother: 'مسح معدة أخرى',
    frequency: 'الدورية',
    location: 'الموقع',
    lastInspections: 'آخر الفحوصات',
  },

  frequency: {
    daily: 'يومي',
    weekly: 'أسبوعي',
    monthly: 'شهري',
  } as Record<string, string>,

  dueStatus: {
    overdue: 'متأخر',
    due_today: 'مستحق اليوم',
    due_soon: 'قريبًا',
    ok: 'منتظم',
  } as Record<string, string>,

  equipment: {
    title: 'المعدات',
    name: 'اسم المعدة',
    code: 'كود المعدة',
    factory: 'المصنع',
    tag: 'رقم المعدة',
    type: 'النوع',
    location: 'الموقع',
    frequency: 'الدورية',
    nextDue: 'الفحص القادم',
    filterType: 'النوع',
    filterStatus: 'الحالة',
    addEquipment: 'إضافة معدة',
    editEquipment: 'تعديل المعدة',
    printLabel: 'طباعة ملصق QR',
    history: 'سجل الفحوصات',
    noHistory: 'لا توجد فحوصات مسجلة بعد',
    inspectNow: 'فحص الآن',
    result: 'النتيجة',
    inspector: 'المفتش',
    pass: 'ناجح',
    fail: 'فاشل',
    qrCode: 'رمز QR',
    deactivateConfirm: 'هل تريد إيقاف هذه المعدة؟ لن تظهر في الفحوصات.',
  },

  label: {
    title: 'ملصق المعدة',
    printHint: 'اضغط "طباعة" — الملصق مصمم لمقاس A6',
  },

  types: {
    title: 'أنواع المعدات وقوائم الفحص',
    addType: 'إضافة نوع',
    typeName: 'اسم النوع',
    defaultFrequency: 'الدورية الافتراضية',
    checklist: 'بنود قائمة الفحص',
    addItem: 'إضافة بند',
    itemText: 'نص البند',
    moveUp: 'أعلى',
    moveDown: 'أسفل',
    noItems: 'لا توجد بنود — أضف أول بند',
    unitsCount: 'عدد المعدات',
  },

  stock: {
    title: 'مخزن المهمات',
    item: 'الصنف',
    size: 'المقاس',
    sku: 'الكود',
    current: 'الرصيد',
    minStock: 'الحد الأدنى',
    belowMin: 'تحت الحد الأدنى',
    stockIn: 'توريد',
    adjust: 'تسوية',
    stockInTitle: 'توريد مخزون',
    adjustTitle: 'تسوية مخزون',
    adjustHint: 'الكمية بالموجب للإضافة وبالسالب للخصم',
    variant: 'الصنف / المقاس',
    qtyPositive: 'الكمية يجب أن تكون أكبر من صفر',
    qtyNotZero: 'الكمية لا يمكن أن تكون صفرًا',
    saved: 'تم تسجيل الحركة',
    movements: 'آخر الحركات',
    manageItems: 'إدارة الأصناف',
    movementType: {
      in: 'توريد',
      issue: 'صرف',
      return: 'إرجاع',
      adjust: 'تسوية',
    } as Record<string, string>,
  },

  ppeItems: {
    title: 'أصناف المهمات',
    addItem: 'إضافة صنف',
    editItem: 'تعديل صنف',
    category: 'الفئة',
    unit: 'الوحدة',
    returnable: 'قابل للإرجاع',
    consumable: 'استهلاكي',
    variants: 'المقاسات',
    addVariant: 'إضافة مقاس',
    sizeLabel: 'المقاس',
    minStock: 'الحد الأدنى',
    skuHint: 'كود فريد للمقاس (مثال: GLV-M)',
  },

  issue: {
    title: 'صرف مهمات',
    employee: 'الموظف',
    pickEmployee: 'اختر الموظف',
    addLine: 'إضافة صنف',
    item: 'الصنف',
    size: 'المقاس',
    available: 'المتاح',
    qty: 'الكمية',
    noLines: 'أضف الأصناف المطلوب صرفها',
    submit: 'تنفيذ الصرف',
    success: 'تم الصرف بنجاح',
    viewSlip: 'عرض إذن الصرف',
    insufficient: 'المخزون غير كافٍ',
    slip: {
      title: 'إذن صرف مهمات وقاية شخصية',
      number: 'رقم الإذن',
      date: 'التاريخ',
      employee: 'الموظف',
      department: 'القسم',
      issuedBy: 'أمين المخزن',
      signature: 'توقيع المستلم',
      item: 'الصنف',
      size: 'المقاس',
      qty: 'الكمية',
      type: 'النوع',
    },
  },

  returns: {
    title: 'إرجاع مهمات',
    pickEmployee: 'اختر الموظف لعرض العهدة القابلة للإرجاع',
    outstanding: 'العهدة المفتوحة',
    noOutstanding: 'لا توجد عهدة قابلة للإرجاع لهذا الموظف',
    issuedAt: 'تاريخ الصرف',
    markReturned: 'إرجاع سليم',
    markDamaged: 'تالف',
    markLost: 'مفقود',
    confirmReturned: 'تأكيد الإرجاع السليم؟ سيعود الصنف إلى المخزون.',
    confirmDamaged: 'تسجيل الصنف كتالف؟ لن يعود إلى المخزون.',
    confirmLost: 'تسجيل الصنف كمفقود؟ لن يعود إلى المخزون.',
    done: 'تم تسجيل العملية',
    status: {
      issued: 'بالعهدة',
      returned: 'مرتجع',
      damaged: 'تالف',
      lost: 'مفقود',
    } as Record<string, string>,
  },

  employees: {
    title: 'الموظفون',
    addEmployee: 'إضافة موظف',
    editEmployee: 'تعديل موظف',
    code: 'الرقم الوظيفي',
    department: 'القسم',
  },

  reports: {
    title: 'التقارير',
    overdueTitle: 'الفحوصات المتأخرة',
    complianceTitle: 'نسبة الالتزام بالفحص (آخر 30 يوم)',
    belowMinTitle: 'أصناف تحت الحد الأدنى',
    byDeptTitle: 'المهمات المصروفة حسب القسم (آخر 30 يوم)',
    daysLate: 'أيام التأخير',
    done: 'منفذ',
    due: 'مطلوب',
    compliance: 'الالتزام',
    dept: 'القسم',
    totalQty: 'إجمالي الكميات',
    issueCount: 'عدد مرات الصرف',
    empty: 'لا توجد بيانات في هذه الفترة',
  },

  users: {
    title: 'المستخدمون',
    role: 'الدور',
    changeRole: 'تغيير الدور',
    deactivateConfirm: 'إيقاف هذا المستخدم؟ لن يتمكن من استخدام التطبيق.',
    hint: 'لإضافة مستخدم جديد: أنشئ الحساب من لوحة تحكم Supabase (Authentication) وسيظهر هنا بدور "مفتش سلامة" تلقائيًا.',
  },

  errors: {
    generic: 'حدث خطأ غير متوقع — حاول مرة أخرى',
    forbidden: 'ليس لديك صلاحية لهذا الإجراء',
    network: 'تعذر الاتصال بالخادم',
  },
} as const

/**
 * Database errors raised by our functions carry Arabic text after
 * a machine-readable prefix (e.g. "INSUFFICIENT_STOCK: ...").
 * Show the Arabic part when present.
 */
export function dbErrorMessage(err: unknown): string {
  const msg =
    typeof err === 'object' && err !== null && 'message' in err
      ? String((err as { message: unknown }).message)
      : String(err)
  const idx = msg.indexOf(': ')
  if (idx > 0 && /^[A-Z_]+$/.test(msg.slice(0, idx))) {
    return msg.slice(idx + 2)
  }
  return msg || t.errors.generic
}
