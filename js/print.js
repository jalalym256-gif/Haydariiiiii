// ========== PRINT FUNCTIONS ==========
// ========== تنظیمات چاپ ==========
const PRINT_DEFAULTS = {
    fontSize:    11,
    tableWidth:  76,
    headerSize:  11,
    lineHeight:  1.6,
    padding:     1.5,
    showDate:    true,
    showPhone:   true,
    showDelivery:true,
    showNotes:   true,
    showCode:    true,
    showModel:   true,
    showPrice:   true,
    boldBorder:  false,
    shopName:    '',
    // فاکتور
    invWidth:     76,
    invFontSize:  13,
    invShopPhone: '۰۷۹۹۷۹۹۰۰۹',
    invFooter:    'با تشکر از انتخاب شما',
    invShowCode:  true,
    invShowPhone: true,
    invShowDate:  true,
    invShowModel: true,
    invShowQty:   true,
    invShowPrice: true,
};

function getPrintSettings() {
    try {
        const saved = localStorage.getItem('alfajr_print_settings');
        return saved ? Object.assign({}, PRINT_DEFAULTS, JSON.parse(saved)) : Object.assign({}, PRINT_DEFAULTS);
    } catch(e) { return Object.assign({}, PRINT_DEFAULTS); }
}

// ========== ساخت متن مدل‌ها برای چاپ (لیبل و فاکتور) ==========
// یک خروجی متنی یکدست از همه‌ی مدل‌های انتخاب‌شده می‌سازه، شامل زیرگزینه‌ها (مثل کفک → با پلت)
function annotateWithSubOptions(type, list, subOptionsForType) {
    if (!Array.isArray(list)) return [];
    const subs = subOptionsForType || {};
    return list.map(m => {
        const chosen = Array.isArray(subs[m]) ? subs[m] : (subs[m] ? [subs[m]] : []);
        return chosen.length ? `${m} (${chosen.join('، ')})` : m;
    });
}

function buildModelText(customer) {
    const models = customer?.models || {};
    const subOptions = (models.subOptions && typeof models.subOptions === 'object') ? models.subOptions : {};

    const yakhun   = Array.isArray(models.yakhun)   ? models.yakhun.join(' / ')   : (models.yakhun   || '');
    const sleeve   = annotateWithSubOptions('sleeve', models.sleeve, subOptions.sleeve).join(' / ');
    const skirt    = Array.isArray(models.skirt)    ? models.skirt.join(' / ')    : '';
    const features = annotateWithSubOptions('features', models.features, subOptions.features).join(' / ');
    const buttons  = Array.isArray(models.buttons)  ? models.buttons.join(' / ')  : '';
    const pati     = Array.isArray(models.pati)     ? models.pati.join(' / ')     : '';
    const trousers = Array.isArray(models.trousers) ? models.trousers.join(' / ') : '';

    // جزئیات عددی (بند کف، عرض پتی، ...) فقط اگه پر شده باشن
    const meas = customer?.measurements || {};
    const detailLines = (AppConfig.DETAIL_FIELDS || [])
        .filter(d => meas[d.key] !== undefined && meas[d.key] !== '' && meas[d.key] !== null)
        .map(d => `${d.label}: ${meas[d.key]}`);

    return [yakhun, sleeve, skirt, features, buttons, pati, trousers, ...detailLines].filter(Boolean).join('\n');
}

// ========== محاسبه‌ی تعداد سفارش × قیمت هر جوره = مبلغ کل ==========
function computeOrderTotal(customer) {
    const qtyRaw = customer?.measurements?.['تعداد_سفارش'];
    const qty = parseInt(qtyRaw, 10);
    const quantity = (!isNaN(qty) && qty > 0) ? qty : 1;

    const priceRaw = customer?.sewingPriceAfghani;
    const unitPrice = (priceRaw !== null && priceRaw !== undefined && priceRaw !== '') ? parseInt(priceRaw, 10) : null;

    const total = (unitPrice !== null && !isNaN(unitPrice)) ? unitPrice * quantity : null;

    return { quantity, unitPrice, total, hasQuantity: !isNaN(qty) && qty > 0 };
}

function savePrintSettings(s) {
    localStorage.setItem('alfajr_print_settings', JSON.stringify(s));
}

// ==========================================
// پنجره‌ی تنظیمات چاپ: دو تب (لیبل / فاکتور) + پیش‌نمایش زنده
// ==========================================
const PS_PRESETS = {
    compact: { fontSize: 9.5, lineHeight: 1.4, padding: 1 },
    normal:  { fontSize: 11,  lineHeight: 1.6, padding: 1.5 },
    large:   { fontSize: 13,  lineHeight: 1.8, padding: 2.5 }
};

// مشتری نمونه برای پیش‌نمایش (اطلاعات واقعی هیچ مشتری‌ای استفاده نمی‌شه)
const PS_SAMPLE_CUSTOMER = {
    id: '1234', name: 'احمد رحیمی', phone: '0799123456',
    measurements: { 'قد': 42, 'شانه_یک': 18, 'شانه_دو': 18, 'آستین_یک': 24, 'آستین_دو': 9, 'آستین_سه': 11, 'بغل': 52, 'دامن': 60, 'گردن': 17, 'شلوار': 100, 'دم_پاچه': 22, 'تعداد_سفارش': 2, 'مقدار_تکه': 5, 'بند_کف': 20 },
    models: { yakhun: ['عربی'], sleeve: ['کفک'], skirt: [], features: [], buttons: [], pati: ['پتی ساده'], trousers: ['شلوار ساده'], subOptions: { sleeve: { 'کفک': ['با پلت'] } } },
    sewingPriceAfghani: 800, deliveryDay: 'شنبه', notes: 'نمونه‌ی توضیحات مشتری'
};

let psActiveTab = 'label';
let psPreviewTimer = null;

function psSwitch(id, label) {
    return `<label class="ps-switch"><input type="checkbox" id="${id}"><span class="ps-switch-ui" aria-hidden="true"></span><span>${label}</span></label>`;
}

function psRange(id, label, min, max, step, unit, lo, hi) {
    return `
        <div class="ps-field">
            <div class="ps-field-top"><label for="${id}">${label}</label><output id="${id}Out" data-unit="${unit}"></output></div>
            <div class="ps-range"><span>${lo}</span><input type="range" id="${id}" min="${min}" max="${max}" step="${step}"><span>${hi}</span></div>
        </div>`;
}

function showPrintSettingsModal() {
    const old = document.getElementById('printSettingsModal');
    if (old) old.remove();

    const modal = document.createElement('div');
    modal.id = 'printSettingsModal';
    modal.className = 'modal-overlay';
    modal.innerHTML = `
        <div class="modal-box ps-box" role="dialog" aria-modal="true" aria-label="تنظیمات چاپ">
            <div class="modal-header">
                <h3><i class="fas fa-print"></i> تنظیمات چاپ</h3>
                <button class="modal-close" aria-label="بستن" onclick="closePrintSettings()"><i class="fas fa-times"></i></button>
            </div>

            <div class="ps-layout">
                <div class="ps-controls">
                    <div class="ps-tabs" role="tablist">
                        <button type="button" class="ps-tab active" role="tab" data-tab="label" onclick="psSetTab('label')"><i class="fas fa-ruler"></i> لیبل اندازه</button>
                        <button type="button" class="ps-tab" role="tab" data-tab="invoice" onclick="psSetTab('invoice')"><i class="fas fa-file-invoice"></i> فاکتور</button>
                    </div>

                    <div class="ps-card">
                        <div class="ps-card-title">برند (مشترک)</div>
                        <div class="ps-field">
                            <label for="psShopName">نام خیاطی</label>
                            <input type="text" id="psShopName" placeholder="خیاطی حیدری">
                        </div>
                    </div>

                    <div class="ps-pane" data-pane="label">
                        <div class="ps-card">
                            <div class="ps-card-title">اندازه و ظاهر</div>
                            <div class="ps-presets" role="group" aria-label="حالت‌های آماده">
                                <button type="button" onclick="psApplyPreset('compact')">فشرده</button>
                                <button type="button" onclick="psApplyPreset('normal')">معمولی</button>
                                <button type="button" onclick="psApplyPreset('large')">درشت</button>
                            </div>
                            <div class="ps-field">
                                <div class="ps-field-top"><label>عرض کاغذ</label><output id="psTableWidthOut" data-unit="mm"></output></div>
                                <div class="ps-presets">${[58, 72, 76, 80, 100].map(w => `<button type="button" onclick="psSetWidth('psTableWidth', ${w})">${w}</button>`).join('')}</div>
                                <input type="range" id="psTableWidth" min="58" max="100" step="1">
                            </div>
                            ${psRange('psFontSize', 'اندازه فونت', 8, 16, 0.5, 'px', 'ریز', 'درشت')}
                            ${psRange('psLineHeight', 'فاصله خطوط', 1, 2.5, 0.1, '', 'فشرده', 'باز')}
                            ${psRange('psPadding', 'فضای داخل سلول‌ها', 0.5, 4, 0.5, 'mm', 'کم', 'زیاد')}
                            ${psSwitch('psBoldBorder', 'خط‌های ضخیم‌تر (برای چاپگرهای ضعیف)')}
                        </div>
                        <div class="ps-card">
                            <div class="ps-card-title">چه چیزهایی چاپ شود</div>
                            <div class="ps-switches">
                                ${psSwitch('psShowCode', 'کد مشتری')}
                                ${psSwitch('psShowDate', 'تاریخ و ساعت')}
                                ${psSwitch('psShowPhone', 'شماره مشتری')}
                                ${psSwitch('psShowModel', 'مدل‌ها')}
                                ${psSwitch('psShowDelivery', 'روز تحویل')}
                                ${psSwitch('psShowPrice', 'تعداد و مبلغ کل')}
                                ${psSwitch('psShowNotes', 'توضیحات')}
                            </div>
                        </div>
                    </div>

                    <div class="ps-pane" data-pane="invoice" hidden>
                        <div class="ps-card">
                            <div class="ps-card-title">سربرگ و پایین فاکتور</div>
                            <div class="ps-field">
                                <label for="psInvShopPhone">شماره‌ی خیاطی (زیر نام)</label>
                                <input type="text" id="psInvShopPhone" inputmode="tel" placeholder="خالی = چاپ نشود">
                            </div>
                            <div class="ps-field">
                                <label for="psInvFooter">متن پایین فاکتور</label>
                                <input type="text" id="psInvFooter" placeholder="خالی = چاپ نشود">
                            </div>
                        </div>
                        <div class="ps-card">
                            <div class="ps-card-title">اندازه</div>
                            <div class="ps-field">
                                <div class="ps-field-top"><label>عرض کاغذ</label><output id="psInvWidthOut" data-unit="mm"></output></div>
                                <div class="ps-presets">${[58, 72, 76, 80].map(w => `<button type="button" onclick="psSetWidth('psInvWidth', ${w})">${w}</button>`).join('')}</div>
                                <input type="range" id="psInvWidth" min="58" max="100" step="1">
                            </div>
                            ${psRange('psInvFontSize', 'اندازه فونت', 10, 18, 0.5, 'px', 'ریز', 'درشت')}
                        </div>
                        <div class="ps-card">
                            <div class="ps-card-title">چه چیزهایی چاپ شود</div>
                            <div class="ps-switches">
                                ${psSwitch('psInvShowCode', 'کد مشتری')}
                                ${psSwitch('psInvShowPhone', 'شماره مشتری')}
                                ${psSwitch('psInvShowDate', 'تاریخ')}
                                ${psSwitch('psInvShowModel', 'مدل یخن')}
                                ${psSwitch('psInvShowQty', 'تعداد سفارش')}
                                ${psSwitch('psInvShowPrice', 'قیمت')}
                            </div>
                        </div>
                    </div>
                </div>

                <div class="ps-preview">
                    <div class="ps-preview-head"><span id="psPreviewTitle">پیش‌نمایش لیبل</span><small>با اطلاعات نمونه</small></div>
                    <div class="ps-paper-desk" id="psDesk">
                        <iframe id="psPreviewFrame" title="پیش‌نمایش چاپ" sandbox="allow-same-origin"></iframe>
                    </div>
                </div>
            </div>

            <div class="modal-footer">
                <button class="btn-secondary" onclick="resetPrintSettingsForm()"><i class="fas fa-undo"></i> بازگشت به پیش‌فرض</button>
                <button class="btn-primary" onclick="saveAndClosePrintSettings()"><i class="fas fa-save"></i> ذخیره تنظیمات</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
    modal.addEventListener('click', (e) => { if (e.target === modal) closePrintSettings(); });
    modal.addEventListener('input', psQueuePreview);
    modal.addEventListener('change', psQueuePreview);

    psActiveTab = 'label';
    fillPrintForm(getPrintSettings());
}

function closePrintSettings() {
    clearTimeout(psPreviewTimer);
    const modal = document.getElementById('printSettingsModal');
    if (modal) modal.remove();
}

function psSetTab(tab) {
    psActiveTab = tab;
    document.querySelectorAll('#printSettingsModal .ps-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
    document.querySelectorAll('#printSettingsModal .ps-pane').forEach(p => { p.hidden = p.dataset.pane !== tab; });
    const title = document.getElementById('psPreviewTitle');
    if (title) title.textContent = tab === 'label' ? 'پیش‌نمایش لیبل' : 'پیش‌نمایش فاکتور';
    psRenderPreview();
}

function psApplyPreset(name) {
    const p = PS_PRESETS[name];
    if (!p) return;
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    set('psFontSize', p.fontSize); set('psLineHeight', p.lineHeight); set('psPadding', p.padding);
    psSyncOutputs();
    psQueuePreview();
}

function psSetWidth(id, mm) {
    const el = document.getElementById(id);
    if (el) el.value = mm;
    psSyncOutputs();
    psQueuePreview();
}

function psSyncOutputs() {
    document.querySelectorAll('#printSettingsModal output').forEach(out => {
        const input = document.getElementById(out.id.replace(/Out$/, ''));
        if (input) out.textContent = input.value + (out.dataset.unit || '');
    });
}

// پر کردن فرم از روی یک تنظیمات
function fillPrintForm(cfg) {
    const set = (id, v) => { const el = document.getElementById(id); if (!el) return; if (el.type === 'checkbox') el.checked = !!v; else el.value = v; };
    set('psShopName', cfg.shopName || '');
    set('psFontSize', cfg.fontSize); set('psTableWidth', cfg.tableWidth);
    set('psLineHeight', cfg.lineHeight); set('psPadding', cfg.padding);
    set('psBoldBorder', cfg.boldBorder);
    set('psShowCode', cfg.showCode); set('psShowDate', cfg.showDate); set('psShowPhone', cfg.showPhone);
    set('psShowModel', cfg.showModel); set('psShowDelivery', cfg.showDelivery);
    set('psShowPrice', cfg.showPrice); set('psShowNotes', cfg.showNotes);
    set('psInvWidth', cfg.invWidth); set('psInvFontSize', cfg.invFontSize);
    set('psInvShopPhone', cfg.invShopPhone || ''); set('psInvFooter', cfg.invFooter || '');
    set('psInvShowCode', cfg.invShowCode); set('psInvShowPhone', cfg.invShowPhone); set('psInvShowDate', cfg.invShowDate);
    set('psInvShowModel', cfg.invShowModel); set('psInvShowQty', cfg.invShowQty); set('psInvShowPrice', cfg.invShowPrice);
    psSyncOutputs();
    psRenderPreview();
}

// خواندن فرم → تنظیمات
function readPrintForm() {
    const val = (id) => { const el = document.getElementById(id); if (!el) throw new Error('فیلد ' + id + ' پیدا نشد'); return el.value; };
    const chk = (id) => { const el = document.getElementById(id); if (!el) throw new Error('فیلد ' + id + ' پیدا نشد'); return el.checked; };
    return {
        shopName: val('psShopName').trim(),
        fontSize: parseFloat(val('psFontSize')), tableWidth: parseInt(val('psTableWidth'), 10),
        lineHeight: parseFloat(val('psLineHeight')), padding: parseFloat(val('psPadding')),
        boldBorder: chk('psBoldBorder'),
        showCode: chk('psShowCode'), showDate: chk('psShowDate'), showPhone: chk('psShowPhone'),
        showModel: chk('psShowModel'), showDelivery: chk('psShowDelivery'),
        showPrice: chk('psShowPrice'), showNotes: chk('psShowNotes'),
        invWidth: parseInt(val('psInvWidth'), 10), invFontSize: parseFloat(val('psInvFontSize')),
        invShopPhone: val('psInvShopPhone').trim(), invFooter: val('psInvFooter').trim(),
        invShowCode: chk('psInvShowCode'), invShowPhone: chk('psInvShowPhone'), invShowDate: chk('psInvShowDate'),
        invShowModel: chk('psInvShowModel'), invShowQty: chk('psInvShowQty'), invShowPrice: chk('psInvShowPrice')
    };
}

// پیش‌نمایش زنده (با کمی تأخیر تا با هر حرکت اسلایدر دوباره ساخته نشه)
function psQueuePreview() {
    psSyncOutputs();
    clearTimeout(psPreviewTimer);
    psPreviewTimer = setTimeout(psRenderPreview, 120);
}

function psRenderPreview() {
    const frame = document.getElementById('psPreviewFrame');
    if (!frame) return;
    let cfg;
    try { cfg = Object.assign({}, PRINT_DEFAULTS, readPrintForm()); } catch (e) { return; }

    const html = psActiveTab === 'label'
        ? buildLabelHtml(cfg, PS_SAMPLE_CUSTOMER)
        : buildInvoiceHtml(cfg, PS_SAMPLE_CUSTOMER, false);
    const mm = psActiveTab === 'label' ? cfg.tableWidth : cfg.invWidth;

    // اندازه‌ی واقعی کاغذ روی صفحه (۱mm ≈ 3.78px)، بعد کوچیک می‌شه تا توی کادر جا بشه
    frame.style.width = Math.round(mm * 3.78) + 'px';
    frame.onload = () => {
        try {
            const doc = frame.contentDocument;
            const h = Math.max(doc.documentElement.scrollHeight, doc.body.scrollHeight);
            frame.style.height = (h + 10) + 'px';
            const desk = document.getElementById('psDesk');
            const scale = Math.min(1, (desk.clientWidth - 24) / frame.offsetWidth);
            frame.style.transform = `scale(${scale})`;
            frame.style.marginBottom = `${-(h + 10) * (1 - scale)}px`;
        } catch (e) { /* پیش‌نمایش اختیاریه */ }
    };
    frame.srcdoc = html;
}

function resetPrintSettingsForm() {
    fillPrintForm(PRINT_DEFAULTS);
}

// دکمه «ذخیره تنظیمات»
function saveAndClosePrintSettings() {
    try {
        const cfg = readPrintForm();
        savePrintSettings(cfg);
        closePrintSettings();

        if (window._printCallback) {
            window._printCallback(cfg);
        } else {
            showNotification('تنظیمات چاپ ذخیره شد', 'success');
        }
    } catch (err) {
        console.error('[Print Settings] خطا در ذخیره تنظیمات:', err);
        showNotification('خطا در ذخیره تنظیمات چاپ: ' + err.message, 'error');
    }
}

function printFullTable() {
    if (currentCustomerIndex === null) {
        showNotification('لطفاً ابتدا یک مشتری انتخاب کنید', 'warning');
        return;
    }
    // مستقیم با تنظیمات ذخیره شده چاپ کن
    _doPrintFullTable(getPrintSettings());
}

// این تابع رو از دکمه "تنظیمات چاپ" صدا بزن
function openPrintSettings() {
    window._printCallback = null; // فقط ذخیره کن، چاپ نکن
    showPrintSettingsModal();
}

// ساخت HTML لیبل (هم برای چاپ، هم برای پیش‌نمایش داخل تنظیمات)
function buildLabelHtml(cfg, customer) {
    const today = new Date();
    const persianDate = today.toLocaleDateString('fa-IR');
    const persianTime = today.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });

    const m  = customer.measurements || {};
    const v  = (field) => m[field] !== undefined && m[field] !== '' ? m[field] : '';

    // مدل‌ها (شامل زیرگزینه‌های آستین)
    const modelText = buildModelText(customer);

    // تعداد سفارش × قیمت هر جوره = مبلغ کل
    const orderCalc = computeOrderTotal(customer);

    // ضخامت خط‌ها بر اساس تنظیمات کاربر
    const bMain  = cfg.boldBorder ? '2.5px' : '1.5px';
    const bCell  = cfg.boldBorder ? '1.5px' : '1px';
    const bThin  = cfg.boldBorder ? '1px'   : '0.5px';

    const printContent = `
<!DOCTYPE html>
<html dir="rtl" lang="fa">
<head>
    <meta charset="UTF-8">
    <title>لیبل حیدری</title>
    <style>
        @page { size: ${cfg.tableWidth}mm auto; margin: 0; }
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
            width: ${cfg.tableWidth}mm;
            font-family: 'Vazirmatn', 'IRANSans', 'Noto Naskh Arabic', 'Noto Sans Arabic', Tahoma, Arial, sans-serif;
            font-size: ${cfg.fontSize}px;
            line-height: ${cfg.lineHeight};
            background: white;
            color: #000;
            padding: 1.5mm 2mm;
        }

        /* ===== نام خیاطی (اختیاری) ===== */
        .shop-name {
            text-align: center;
            font-weight: bold;
            font-size: 13px;
            padding-bottom: 1mm;
        }

        /* ===== هدر ===== */
        .hdr {
            border: ${bMain} solid #000;
            margin-bottom: 1mm;
        }
        .hdr-r1, .hdr-r2 {
            display: flex;
            justify-content: space-between;
            padding: 0.8mm 2mm;
            font-size: 10.5px;
        }
        .hdr-r1 { border-bottom: ${bCell} solid #000; }
        .bold { font-weight: bold; }

        /* ===== جدول اصلی ===== */
        .main {
            width: 100%;
            border-collapse: collapse;
            border: ${bMain} solid #000;
        }
        .main td {
            border: ${bCell} solid #000;
            padding: 0;
            vertical-align: top;
        }

        /* ستون مدل - چپ */
        .col-model {
            width: 26mm;
            padding: 1.5mm;
        }
        .model-title {
            font-weight: bold;
            font-size: 11px;
            text-align: center;
            border-bottom: ${bCell} solid #000;
            padding-bottom: 1mm;
            margin-bottom: 1.5mm;
        }
        .model-body {
            font-size: 10px;
            line-height: 2;
            white-space: pre-line;
        }

        /* ستون اندازه‌ها - راست */
        .col-meas { width: ${cfg.showModel ? '50mm' : '100%'}; padding: 0; }

        /* جدول داخلی اندازه‌ها */
        .mt {
            width: 100%;
            border-collapse: collapse;
        }
        .mt td {
            border: none;
            border-bottom: ${bThin} solid #bbb;
            padding: ${cfg.padding}mm ${cfg.padding+0.5}mm;
            font-size: ${cfg.fontSize}px;
        }
        .mt tr:last-child td { border-bottom: none; }

        .lbl {
            font-weight: bold;
            width: 14mm;
            white-space: nowrap;
        }
        .val {
            text-align: center;
            border-right: ${bThin} solid #bbb !important;
            min-width: 9mm;
            font-weight: bold;
        }

        /* ردیف پایین */
        .footer-row td {
            border-top: ${bMain} solid #000 !important;
            padding: 1mm 1.5mm;
            font-size: 10px;
        }
        .footer-lbl { font-weight: bold; width: 18mm; }
    </style>
</head>
<body>

    ${cfg.shopName ? `<div class="shop-name">${escapeHtml(cfg.shopName)}</div>` : ''}

    <!-- هدر -->
    <div class="hdr">
        <div class="hdr-r1">
            ${cfg.showCode ? `<span class="bold">کد: ${escapeHtml(customer.id)}</span>` : '<span></span>'}
            <span>نام: <span class="bold">${escapeHtml(customer.name || '')}</span></span>
        </div>
        <div class="hdr-r2">
            ${cfg.showDate ? `<span>تاریخ: ${persianDate} - ${persianTime}</span>` : '<span></span>'}
            ${cfg.showPhone ? `<span>شماره: <span class="bold">${escapeHtml(customer.phone || '')}</span></span>` : ''}
        </div>
    </div>

    <!-- جدول اصلی -->
    <table class="main">
        <tr>
            <!-- اندازه‌ها - راست -->
            <td class="col-meas">
                <table class="mt">
                    <tr>
                        <td class="lbl">قد</td>
                        <td class="val" colspan="3">${v('قد')}</td>
                    </tr>
                    <tr>
                        <td class="lbl">شانه</td>
                        <td class="val">${v('شانه_یک')}</td>
                        <td class="val" colspan="2">${v('شانه_دو')}</td>
                    </tr>
                    <tr>
                        <td class="lbl">آستین</td>
                        <td class="val">${v('آستین_یک')}</td>
                        <td class="val">${v('آستین_دو')}</td>
                        <td class="val">${v('آستین_سه')}</td>
                    </tr>
                    <tr>
                        <td class="lbl">بغل</td>
                        <td class="val" colspan="3">${v('بغل')}</td>
                    </tr>
                    <tr>
                        <td class="lbl">دامن</td>
                        <td class="val" colspan="3">${v('دامن')}</td>
                    </tr>
                    <tr>
                        <td class="lbl">گردن</td>
                        <td class="val" colspan="3">${v('گردن')}</td>
                    </tr>
                    <tr>
                        <td class="lbl">شلوار</td>
                        <td class="val" colspan="3">${v('شلوار')}</td>
                    </tr>
                    <tr>
                        <td class="lbl">پاچه</td>
                        <td class="val" colspan="3">${v('دم_پاچه')}</td>
                    </tr>
                    <tr>
                        <td class="lbl">ب</td>
                        <td class="val">${v('بر_تمبان')}</td>
                        <td class="lbl" style="border-right:${bThin} solid #bbb">خ</td>
                        <td class="val">${v('خشتک')}</td>
                    </tr>
                    <tr>
                        <td class="lbl">چاک پتی</td>
                        <td class="val">${v('چاک_پتی')}</td>
                        <td class="lbl" style="border-right:${bThin} solid #bbb">زیربغل</td>
                        <td class="val">${v('دور_سینه')}</td>
                    </tr>
                </table>
            </td>

            <!-- مدل - چپ -->
            ${cfg.showModel ? `
            <td class="col-model">
                <div class="model-title">مدل</div>
                <div class="model-body">${escapeHtml(modelText || '—')}</div>
            </td>
            ` : ''}
        </tr>

        <!-- ردیف پایین: تعداد سفارش / زیربغل / مقدار -->
        <tr class="footer-row">
            <td colspan="2">
                <table style="width:100%;border-collapse:collapse;">
                    <tr>
                        <td class="footer-lbl">تعداد سفارش</td>
                        <td style="border-right:${bThin} solid #bbb;border-left:${bThin} solid #bbb;padding:0 2mm;min-width:8mm;text-align:center;font-weight:bold;">${v('تعداد_سفارش')}</td>
                        <td class="footer-lbl" style="padding-right:2mm;">مقدار تکه</td>
                        <td style="padding:0 2mm;min-width:8mm;text-align:center;font-weight:bold;">${v('مقدار_تکه')}</td>
                    </tr>
                </table>
            </td>
        </tr>

        ${cfg.showPrice && orderCalc.total !== null ? `
        <tr class="footer-row">
            <td colspan="2" style="padding:${cfg.padding}mm 2mm;">
                ${orderCalc.quantity > 1
                    ? `${orderCalc.quantity} جوره × ${formatPrice(orderCalc.unitPrice)} = <strong>${formatPrice(orderCalc.total)} ${currentCurrency}</strong>`
                    : `مبلغ کل: <strong>${formatPrice(orderCalc.total)} ${currentCurrency}</strong>`}
            </td>
        </tr>
        ` : ''}

        ${cfg.showDelivery && customer.deliveryDay ? `
        <tr class="footer-row">
            <td colspan="2" style="padding:${cfg.padding}mm 2mm;">
                تحویل: <strong>${escapeHtml(customer.deliveryDay)}</strong>
            </td>
        </tr>
        ` : ''}

        ${cfg.showNotes && customer.notes ? `
        <tr class="footer-row">
            <td colspan="2" style="padding:${cfg.padding}mm 2mm; white-space:pre-line; font-size:10px;">
                توضیحات: ${escapeHtml(customer.notes)}
            </td>
        </tr>
        ` : ''}
    </table>

</body>
</html>`;

    return printContent;
}

function _doPrintFullTable(cfg) {
    if (currentCustomerIndex === null) return;
    const printContent = buildLabelHtml(cfg, customers[currentCustomerIndex]);

    const printWindow = window.open('', '_blank', 'width=400,height=700');
    if (!printWindow) {
        showNotification('لطفاً popup را در مرورگر مجاز کنید', 'warning');
        return;
    }
    printWindow.document.write(printContent);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
        printWindow.print();
        printWindow.close();
    }, 500);
}


// ساخت HTML فاکتور (autoPrint=false برای پیش‌نمایش)
function buildInvoiceHtml(cfg, customer, autoPrint) {
    const today = new Date();
    const persianDate = today.toLocaleDateString('fa-IR');

    // فقط مدل یخن (بدون آستین/دامن/ویژگی/دکمه)
    const yakhunText = Array.isArray(customer.models?.yakhun) ? customer.models.yakhun.join(' / ') : (customer.models?.yakhun || '');

    // تعداد سفارش و قیمت، همون‌طور که کاربر وارد کرده — بدون هیچ ضرب و تقسیمی
    const orderQtyRaw = customer.measurements?.['تعداد_سفارش'];
    const orderQtyText = (orderQtyRaw !== undefined && orderQtyRaw !== '' && orderQtyRaw !== null) ? orderQtyRaw : '';
    const priceText = (customer.sewingPriceAfghani !== undefined && customer.sewingPriceAfghani !== null && customer.sewingPriceAfghani !== '')
        ? formatPrice(customer.sewingPriceAfghani) : '';

    const printContent = `
<!DOCTYPE html>
<html dir="rtl" lang="fa">
<head>
    <meta charset="UTF-8">
    <title>فاکتور حیدری</title>
    <style>
        @page { 
            size: ${cfg.invWidth}mm auto; 
            margin: 0mm; 
            padding: 0;
        }
        body { 
            width: ${cfg.invWidth - 4}mm; 
            padding: 5mm; 
            font-family: 'Vazirmatn', 'IRANSans', 'Noto Naskh Arabic', 'Noto Sans Arabic', Tahoma, Arial, sans-serif; 
            font-size: ${cfg.invFontSize}px; 
            margin: 0 auto;
            background: white;
            color: black;
            line-height: 1.5;
        }
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        .invoice {
            padding: 3mm;
        }
        .header {
            text-align: center;
            padding-bottom: 2mm;
            margin-bottom: 3mm;
        }
        .logo {
            font-size: 18px;
            font-weight: bold;
            color: #000;
            margin-bottom: 1mm;
        }
        .contact {
            font-size: 12px;
        }
        .customer-info {
            margin: 3mm 0;
            padding: 2mm;
            background: #f5f5f5;
            border-radius: 1px;
        }
        .info-row {
            display: flex;
            justify-content: space-between;
            margin-bottom: 1mm;
            font-size: 12px;
        }
        .info-label {
            font-weight: bold;
            min-width: 20mm;
        }
        .details-table {
            width: 100%;
            border-collapse: collapse;
            font-size: 12px;
            margin: 3mm 0;
        }
        .details-table td {
            padding: 1.5mm;
            vertical-align: middle;
        }
        .col-label {
            width: 30%;
            background: #f8f8f8;
            font-weight: bold;
        }
        .col-value {
            width: 70%;
        }
        .thank-you {
            text-align: center;
            margin-top: 3mm;
            padding: 2mm;
            border-top: 0.5px solid #000;
            font-size: 11px;
            color: #000;
        }
        .brand {
            font-weight: bold;
            font-size: 12px;
        }
        @media print {
            body {
                margin: 0;
                padding: 5mm;
            }
        }
    </style>
</head>
<body>
    <div class="invoice">
        <div class="header">
            <div class="logo">${cfg.shopName ? escapeHtml(cfg.shopName) : 'خیاطی حیدری'}</div>
            ${cfg.invShopPhone ? `<div class="contact">${escapeHtml(cfg.invShopPhone)}</div>` : ''}
        </div>
        
        <div class="customer-info">
            <div class="info-row">
                <span class="info-label">مشتری:</span>
                <span class="info-value">${escapeHtml(customer.name || 'بدون نام')}</span>
            </div>
            ${cfg.invShowPhone ? `
            <div class="info-row">
                <span class="info-label">تلفن:</span>
                <span class="info-value">${escapeHtml(customer.phone || 'بدون شماره')}</span>
            </div>
            ` : ''}
            ${cfg.invShowCode ? `
            <div class="info-row">
                <span class="info-label">کد مشتری:</span>
                <span class="info-value">${escapeHtml(customer.id)}</span>
            </div>
            ` : ''}
            ${cfg.invShowDate ? `
            <div class="info-row">
                <span class="info-label">تاریخ:</span>
                <span class="info-value">${persianDate}</span>
            </div>
            ` : ''}
        </div>
        
        <table class="details-table">
            ${cfg.invShowModel ? `<tr>
                <td class="col-label">مدل یخن</td>
                <td class="col-value">${escapeHtml(yakhunText || '-')}</td>
            </tr>` : ''}
            ${cfg.invShowQty ? `<tr>
                <td class="col-label">تعداد سفارش</td>
                <td class="col-value">${escapeHtml(String(orderQtyText || '-'))}</td>
            </tr>` : ''}
            ${cfg.invShowPrice ? `<tr>
                <td class="col-label">قیمت</td>
                <td class="col-value">${priceText ? `${priceText} ${currentCurrency}` : '-'}</td>
            </tr>` : ''}
        </table>
        
        <div class="thank-you">
            ${cfg.invFooter ? `<div>${escapeHtml(cfg.invFooter)}</div>` : ''}
            <div class="brand">${cfg.shopName ? escapeHtml(cfg.shopName) : 'خیاطی حیدری'}</div>
        </div>
    </div>
    
    ${autoPrint ? `<script>
        window.onload = function() {
            setTimeout(function() {
                window.print();
                setTimeout(function() {
                    window.close();
                }, 500);
            }, 300);
        };
        window.onbeforeunload = null;
    <\/script>` : ''}
</body>
</html>`;
    return printContent;
}

function printProfessionalInvoice() {
    if (currentCustomerIndex === null) {
        showNotification('لطفاً ابتدا یک مشتری انتخاب کنید', 'warning');
        return;
    }
    const printContent = buildInvoiceHtml(getPrintSettings(), customers[currentCustomerIndex], true);

    const printWindow = window.open('', '_blank', 'width=600,height=800,toolbar=no,scrollbars=no,status=no');
    if (printWindow) {
        printWindow.document.write(printContent);
        printWindow.document.close();
        printWindow.focus();
    } else {
        showNotification('لطفاً popup blocker را غیرفعال کنید', 'error');
    }
}

function addPrintButtons() {
    const printContainer = document.getElementById('printButtonsContainer');
    if (printContainer) {
        printContainer.innerHTML = `
            <button class="btn-primary" onclick="printFullTable()">
                <i class="fas fa-print"></i>
                چاپ لیبل اندازه
            </button>
            <button class="btn-secondary" onclick="printProfessionalInvoice()">
                <i class="fas fa-file-invoice"></i>
                چاپ فاکتور
            </button>
            <button class="btn-secondary" onclick="openPrintSettings()" title="تنظیمات چاپ لیبل" style="padding: 10px 14px;">
                <i class="fas fa-sliders-h"></i>
                تنظیمات چاپ
            </button>
        `;
    }
}