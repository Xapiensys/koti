import './styles.css';
import { canvasToBlob, renderDocumentToCanvas, renderDocumentToPdfBlob } from './exporter';
import { verifyProLicense } from './license';
import { buildWhatsAppSummaryText, calculateTotals, formatMoney, parseWhatsAppInput } from './parser';
import { CURRENCIES, getRubroConfig, RUBROS, THEMES } from './presets';
import {
  createBlankQuote,
  deleteFromHistory,
  FREE_MONTHLY_EXPORTS,
  loadCurrentDoc,
  loadHistory,
  loadProfile,
  loadUsage,
  recordExportUse,
  saveCurrentDoc,
  saveProfile,
  saveUsage,
  uid,
  upsertHistory,
} from './storage';
import type {
  BusinessProfile,
  CurrencyCode,
  DocMode,
  QuoteDocument,
  QuoteStatus,
  RubroId,
  TaxMode,
  ThemeId,
  UsageState,
} from './types';

type ActiveTab = 'studio' | 'history' | 'business' | 'pro';

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

const XAPIENSYS_WA = '51914300593';

let activeTab: ActiveTab = 'studio';
let profile: BusinessProfile = loadProfile();
let doc: QuoteDocument = loadCurrentDoc(profile);
let history: QuoteDocument[] = loadHistory();
let usage: UsageState = loadUsage();
let isListening = false;
let recognition: SpeechRecognitionLike | null = null;
let previewTimer: number | null = null;
let toastTimer: number | null = null;

const appRoot = document.querySelector<HTMLDivElement>('#app')!;

function symbol(): string {
  return CURRENCIES[profile.currency]?.symbol ?? 'S/';
}

function escapeHtml(s: string): string {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function showToast(msg: string): void {
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.textContent = msg;
  document.body.appendChild(el);
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.remove(), 3600);
}

function scheduleCanvasRefresh(immediate = false): void {
  if (previewTimer) window.clearTimeout(previewTimer);
  const run = async () => {
    const slot = document.querySelector<HTMLElement>('#canvas-slot');
    if (!slot) return;
    const rendered = await renderDocumentToCanvas(doc, profile, usage.isPro, { format: 'card' });
    slot.replaceChildren(rendered);
  };
  if (immediate) {
    void run();
  } else {
    previewTimer = window.setTimeout(() => void run(), 75);
  }
}

function updateLiveTotalBadges(): void {
  const totals = calculateTotals(doc.items, doc.taxMode, doc.discount);
  const formatted = formatMoney(totals.grandTotal, symbol());
  document.querySelectorAll('[data-live-total]').forEach((el) => {
    el.textContent = formatted;
  });
  document.querySelectorAll('[data-live-count]').forEach((el) => {
    el.textContent = `${doc.items.length} ${doc.items.length === 1 ? 'ítem' : 'ítems'}`;
  });
}

function syncDocModeCode(nextMode: DocMode): void {
  doc.mode = nextMode;
  const digits = doc.code.replace(/^[A-Z]+-/, '') || String(profile.nextNumber).padStart(3, '0');
  doc.code = `${nextMode === 'recibo' ? 'REC' : 'COT'}-${digits}`;
}

function renderApp(): void {
  const rubroCfg = getRubroConfig(profile.rubro);
  const totals = calculateTotals(doc.items, doc.taxMode, doc.discount);
  const remainingFree = Math.max(0, FREE_MONTHLY_EXPORTS - usage.exportsThisMonth);

  appRoot.innerHTML = `
    <header class="topbar">
      <a class="brand" href="#studio" data-nav="studio">
        <img class="brand-icon" src="./icon.svg" alt="Logo Koti" width="38" height="38" />
        <span class="brand-title">
          <strong>Koti <span class="badge-30s">30s</span></strong>
          <small>por Xapiensys</small>
        </span>
      </a>
      <nav class="nav-tabs" aria-label="Secciones de Koti">
        <button type="button" class="tab-btn ${activeTab === 'studio' ? 'is-active' : ''}" data-nav="studio">
          ⚡ <span>Cotizar</span>
        </button>
        <button type="button" class="tab-btn ${activeTab === 'history' ? 'is-active' : ''}" data-nav="history">
          📂 <span class="tab-label-hide-sm">Historial</span>
          ${history.length > 0 ? `<span class="count-pill">${history.length}</span>` : ''}
        </button>
        <button type="button" class="tab-btn ${activeTab === 'business' ? 'is-active' : ''}" data-nav="business">
          🏪 <span class="tab-label-hide-sm">Mi Negocio</span>
        </button>
        <button type="button" class="tab-btn" id="btn-pwa-install" hidden>
          📲 <span>Instalar App</span>
        </button>
        <button type="button" class="tab-btn pro-pill ${usage.isPro ? 'is-pro' : ''} ${activeTab === 'pro' ? 'is-active' : ''}" data-nav="pro">
          ${usage.isPro ? '👑 Pro Activo' : '👑 Pro'}
        </button>
      </nav>
    </header>

    <main class="workspace">
      ${activeTab === 'studio' ? renderStudioHtml(rubroCfg, totals.grandTotal, remainingFree) : ''}
      ${activeTab === 'history' ? renderHistoryHtml() : ''}
      ${activeTab === 'business' ? renderBusinessHtml() : ''}
      ${activeTab === 'pro' ? renderProHtml(remainingFree) : ''}
    </main>

    ${
      activeTab === 'studio'
        ? `
    <div class="mobile-sticky-bar">
      <div class="mobile-total">
        <strong data-live-total>${formatMoney(totals.grandTotal, symbol())}</strong>
        <small data-live-count>${doc.items.length} ${doc.items.length === 1 ? 'ítem' : 'ítems'}</small>
      </div>
      <div class="mobile-sticky-btns">
        <button type="button" class="mobile-preview-jump" id="btn-jump-preview">👁️ Vista previa</button>
        <button type="button" class="mobile-wa-fast" id="btn-mobile-wa">🟢 WhatsApp</button>
      </div>
    </div>`
        : ''
    }
  `;

  bindEvents();
  if (activeTab === 'studio') {
    scheduleCanvasRefresh(true);
  }
}

function renderStudioHtml(
  rubroCfg: ReturnType<typeof getRubroConfig>,
  grandTotal: number,
  remainingFree: number,
): string {
  const allQuickChips = [...profile.customPresets, ...rubroCfg.items];

  return `
    <div class="studio-grid">
      <!-- COLUMNA IZQUIERDA: ENTRADA RÁPIDA SIN ESTRÉS -->
      <section aria-label="Armar cotización">
        <div class="panel magic-panel">
          <div class="magic-head">
            <h1>💬 Escribe o dicta como en WhatsApp</h1>
            <button type="button" class="demo-btn" id="btn-fill-demo">✨ Probar ejemplo en 1 clic</button>
          </div>

          <div class="rubros-bar" role="tablist" aria-label="Tu oficio o rubro">
            ${RUBROS.map(
              (r) => `
              <button type="button" class="rubro-chip ${profile.rubro === r.id ? 'is-selected' : ''}" data-rubro="${r.id}">
                <span>${r.emoji}</span> ${escapeHtml(r.name)}
              </button>`,
            ).join('')}
          </div>

          <div class="chat-composer">
            <textarea
              id="magic-input"
              rows="2"
              placeholder="Ej: ${escapeHtml(rubroCfg.examplePrompt)}"
              aria-label="Escribe tus servicios y precios como en un mensaje de WhatsApp"
            ></textarea>
            <div class="composer-actions">
              <button
                type="button"
                class="mic-btn ${isListening ? 'is-listening' : ''}"
                id="btn-voice"
                title="Dictar cotización por voz"
                aria-label="Dictar cotización por voz"
              >🎙️</button>
              <button type="button" class="send-magic-btn" id="btn-parse-magic">
                Agregar <span>➤</span>
              </button>
            </div>
          </div>
          <p class="magic-hint">
            <span>Tip: escribe varios ítems separados por coma o Enter y Koti arma todo solo.</span>
            <span>Moneda: <strong>${escapeHtml(symbol())}</strong></span>
          </p>

          <div class="quick-section">
            <div class="quick-label">
              <span>⚡ Toques rápidos (${escapeHtml(rubroCfg.name)})</span>
              <span>1 toque = sumar</span>
            </div>
            <div class="quick-chips">
              ${allQuickChips
                .map(
                  (chip) => `
                <button
                  type="button"
                  class="preset-chip"
                  data-preset-label="${escapeHtml(chip.label)}"
                  data-preset-price="${chip.price}"
                >
                  <span>+ ${escapeHtml(chip.label)}</span>
                  <b>${formatMoney(chip.price, symbol())}</b>
                </button>`,
                )
                .join('')}
            </div>
          </div>
        </div>

        <div class="panel">
          <div class="doc-toolbar">
            <div class="mode-switch" role="group" aria-label="Tipo de documento">
              <button type="button" class="${doc.mode === 'cotizacion' ? 'is-on' : ''}" data-mode="cotizacion">
                📄 Cotización
              </button>
              <button type="button" class="${doc.mode === 'recibo' ? 'is-on' : ''}" data-mode="recibo">
                ✅ Nota / Recibo
              </button>
            </div>
            <button type="button" class="new-quote-btn" id="btn-new-doc">➕ Nueva (${escapeHtml(doc.code)})</button>
          </div>

          <div class="field-grid cols-3">
            <div class="field">
              <label for="inp-client">Cliente / Empresa</label>
              <input id="inp-client" type="text" placeholder="Ej. Carlos Gómez / Clínica Luz" value="${escapeHtml(doc.clientName)}" />
            </div>
            <div class="field">
              <label for="inp-project">Trabajo / Equipo (opcional)</label>
              <input id="inp-project" type="text" placeholder="Ej. Laptop Lenovo / Sala 2do piso" value="${escapeHtml(doc.projectTitle)}" />
            </div>
            <div class="field">
              <label for="inp-wa-phone">WhatsApp cliente (opcional)</label>
              <input id="inp-wa-phone" type="tel" placeholder="Ej. 999888777" value="${escapeHtml(doc.clientPhone)}" />
            </div>
          </div>

          <div class="items-header">
            <h2>Detalle (<span data-live-count>${doc.items.length} ${doc.items.length === 1 ? 'ítem' : 'ítems'}</span>)</h2>
            <button type="button" class="add-manual-btn" id="btn-add-blank">+ Fila manual</button>
          </div>

          <div class="items-list" id="items-container">
            ${
              doc.items.length === 0
                ? `<div class="empty-items">Escribe arriba como en WhatsApp o toca un botón rápido para agregar servicios en segundos ⚡</div>`
                : doc.items
                    .map(
                      (it) => `
                  <div class="item-row" data-item-id="${it.id}">
                    <input
                      type="text"
                      class="item-desc-input"
                      data-field="desc"
                      value="${escapeHtml(it.description)}"
                      aria-label="Descripción del ítem"
                    />
                    <div class="qty-stepper">
                      <button type="button" data-qty-delta="-1" aria-label="Disminuir cantidad">−</button>
                      <span data-qty-val>${it.qty}</span>
                      <button type="button" data-qty-delta="1" aria-label="Aumentar cantidad">+</button>
                    </div>
                    <div class="price-wrap">
                      <span>${escapeHtml(symbol())}</span>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        data-field="price"
                        value="${it.unitPrice}"
                        aria-label="Precio unitario"
                      />
                    </div>
                    <div class="item-actions">
                      <button type="button" class="icon-action-btn" data-star-item="${it.id}" title="Guardar en mis botones rápidos">⭐</button>
                      <button type="button" class="icon-action-btn del" data-del-item="${it.id}" title="Quitar ítem">✕</button>
                    </div>
                  </div>`,
                    )
                    .join('')
            }
          </div>

          <details class="extra-details">
            <summary>⚙️ Opciones de IGV, descuento, garantía y notas <span>▾</span></summary>
            <div class="extra-body">
              <div class="field-grid cols-3">
                <div class="field">
                  <label for="sel-tax">Impuesto (IGV / IVA)</label>
                  <select id="sel-tax">
                    <option value="none" ${doc.taxMode === 'none' ? 'selected' : ''}>Sin IGV (Recibo / Directo)</option>
                    <option value="plus18" ${doc.taxMode === 'plus18' ? 'selected' : ''}>+ Sumar 18% IGV</option>
                    <option value="included" ${doc.taxMode === 'included' ? 'selected' : ''}>Desglosar 18% incluido</option>
                  </select>
                </div>
                <div class="field">
                  <label for="inp-discount">Descuento (${escapeHtml(symbol())})</label>
                  <input id="inp-discount" type="number" min="0" step="1" value="${doc.discount}" />
                </div>
                <div class="field">
                  <label for="inp-validity">Validez (días)</label>
                  <input id="inp-validity" type="number" min="1" max="90" value="${doc.validityDays}" />
                </div>
              </div>
              <div class="field-grid cols-2">
                <div class="field">
                  <label for="inp-warranty">Garantía ofrecida</label>
                  <input id="inp-warranty" type="text" value="${escapeHtml(doc.warrantyText)}" />
                </div>
                <div class="field">
                  <label for="inp-terms">Condición de pago</label>
                  <input id="inp-terms" type="text" value="${escapeHtml(doc.paymentTerms)}" />
                </div>
              </div>
              <div class="field">
                <label for="inp-notes">Observaciones / Alcance adicional</label>
                <textarea id="inp-notes" rows="2" placeholder="Ej. No incluye materiales adicionales fuera de presupuesto.">${escapeHtml(doc.notes)}</textarea>
              </div>
            </div>
          </details>
        </div>
      </section>

      <!-- COLUMNA DERECHA: DISEÑO ARTÍSTICO EN VIVO Y ENVÍO EN 1 TOQUE -->
      <aside class="preview-column" id="preview-section" aria-label="Vista previa y exportación">
        <div class="theme-picker" role="radiogroup" aria-label="Estilo visual de la cotización">
          ${THEMES.map(
            (th) => `
            <button
              type="button"
              class="theme-swatch ${doc.theme === th.id ? 'is-selected' : ''}"
              data-theme="${th.id}"
            >
              <span class="swatch-dots">
                <i style="background:${th.previewBg}"></i>
                <i style="background:${th.previewAccent}"></i>
              </span>
              <strong>${escapeHtml(th.name)}</strong>
            </button>`,
          ).join('')}
        </div>

        <div class="canvas-stage" id="canvas-slot" aria-live="polite"></div>

        <div class="export-actions">
          <button type="button" class="btn-wa-share" id="btn-share-wa">
            <span>🟢</span> Enviar por WhatsApp · <span data-live-total>${formatMoney(grandTotal, symbol())}</span>
          </button>
          <div class="secondary-exports">
            <button type="button" class="btn-sec-export" id="btn-dl-pdf">📄 Descargar PDF A4</button>
            <button type="button" class="btn-sec-export" id="btn-dl-png">🖼️ Imagen HD</button>
            <button type="button" class="btn-sec-export" id="btn-copy-img">📋 Copiar tarjeta</button>
          </div>
        </div>

        <div class="usage-meter">
          ${
            usage.isPro
              ? `<span>👑 <strong>${escapeHtml(usage.proPlanLabel)}</strong> · Exportaciones ilimitadas</span>`
              : `<span>Plan Gratis: <strong>${remainingFree} de ${FREE_MONTHLY_EXPORTS}</strong> envíos libres este mes</span>
                 <button type="button" data-nav="pro">Quitar sello + poner mi logo →</button>`
          }
        </div>
      </aside>
    </div>
  `;
}

function renderHistoryHtml(): string {
  const sym = symbol();
  const totalQuoted = history.reduce(
    (s, q) => s + calculateTotals(q.items, q.taxMode, q.discount).grandTotal,
    0,
  );
  const totalClosed = history
    .filter((q) => q.status === 'aprobada' || q.status === 'cobrada' || q.mode === 'recibo')
    .reduce((s, q) => s + calculateTotals(q.items, q.taxMode, q.discount).grandTotal, 0);

  return `
    <section class="subview">
      <div class="stats-cards">
        <div class="stat-card">
          <small>Documentos guardados</small>
          <strong>${history.length}</strong>
        </div>
        <div class="stat-card">
          <small>Total cotizado</small>
          <strong style="color:var(--cyan)">${formatMoney(totalQuoted, sym)}</strong>
        </div>
        <div class="stat-card">
          <small>Aprobado / Cobrado</small>
          <strong style="color:var(--wa)">${formatMoney(totalClosed, sym)}</strong>
        </div>
      </div>

      ${
        history.length === 0
          ? `<div class="panel empty-items">Aún no tienes cotizaciones guardadas. Cada vez que envíes o descargues una cotización aparecerá aquí automáticamente.</div>`
          : `<div class="history-list">
              ${history
                .map((h) => {
                  const amt = calculateTotals(h.items, h.taxMode, h.discount).grandTotal;
                  return `
                  <article class="history-card">
                    <div class="history-meta">
                      <strong>${escapeHtml(h.code)} · ${escapeHtml(h.clientName || 'Cliente General')}</strong>
                      <p>${escapeHtml(h.projectTitle || `${h.items.length} servicio(s)`)} · ${new Date(h.updatedAt).toLocaleDateString('es-PE')}</p>
                    </div>
                    <div class="history-right">
                      <span class="history-amount">${formatMoney(amt, sym)}</span>
                      <select data-hist-status="${h.id}" aria-label="Estado de la cotización" style="padding:6px 10px;border-radius:9px;background:#0a0b11;border:1px solid var(--border-strong)">
                        <option value="borrador" ${h.status === 'borrador' ? 'selected' : ''}>📝 Borrador</option>
                        <option value="enviada" ${h.status === 'enviada' ? 'selected' : ''}>📤 Enviada</option>
                        <option value="aprobada" ${h.status === 'aprobada' ? 'selected' : ''}>🤝 Aprobada</option>
                        <option value="cobrada" ${h.status === 'cobrada' ? 'selected' : ''}>💰 Cobrada</option>
                      </select>
                      <button type="button" class="btn-sec-export" data-open-hist="${h.id}">Abrir</button>
                      <button type="button" class="btn-sec-export" data-dup-hist="${h.id}">Duplicar</button>
                      <button type="button" class="icon-action-btn del" data-del-hist="${h.id}" title="Eliminar">✕</button>
                    </div>
                  </article>`;
                })
                .join('')}
            </div>`
      }
    </section>
  `;
}

function renderBusinessHtml(): string {
  return `
    <section class="subview">
      <div class="panel">
        <h1 style="margin-top:0;font-family:var(--font-head)">🏪 Datos de tu Negocio o Taller</h1>
        <p style="color:var(--muted);margin-top:-6px">Configúralo una sola vez y saldrá impecable en todas tus cotizaciones y recibos.</p>

        <div class="field-grid cols-2" style="margin-top:16px">
          <div class="field">
            <label for="biz-name">Nombre comercial o tu nombre profesional</label>
            <input id="biz-name" type="text" placeholder="Ej. Soluciones Eléctricas Rojas / Xapiensys" value="${escapeHtml(profile.businessName)}" />
          </div>
          <div class="field">
            <label for="biz-tagline">Especialidad / Subtítulo debajo del nombre</label>
            <input id="biz-tagline" type="text" placeholder="Ej. Soporte Técnico, Redes y CCTV" value="${escapeHtml(profile.tagline)}" />
          </div>
          <div class="field">
            <label for="biz-phone">Tu WhatsApp / Teléfono de contacto</label>
            <input id="biz-phone" type="text" placeholder="Ej. +51 999 888 777" value="${escapeHtml(profile.phone)}" />
          </div>
          <div class="field">
            <label for="biz-doc">RUC / DNI / Identificación fiscal</label>
            <input id="biz-doc" type="text" placeholder="Ej. 10456789012" value="${escapeHtml(profile.documentId)}" />
          </div>
          <div class="field">
            <label for="biz-currency">Moneda principal</label>
            <select id="biz-currency">
              ${Object.entries(CURRENCIES)
                .map(
                  ([code, meta]) =>
                    `<option value="${code}" ${profile.currency === code ? 'selected' : ''}>${escapeHtml(meta.label)}</option>`,
                )
                .join('')}
            </select>
          </div>
          <div class="field">
            <label for="biz-address">Ciudad / Dirección</label>
            <input id="biz-address" type="text" placeholder="Ej. Lima, Perú · Atención a domicilio" value="${escapeHtml(profile.address)}" />
          </div>
        </div>

        <div class="field" style="margin-top:12px">
          <label for="biz-pay">Tus cuentas de cobro (Yape, Plin, BCP, BBVA, CCI…)</label>
          <input id="biz-pay" type="text" placeholder="Ej. Yape / Plin: 999 888 777 (Juan Rojas) · BCP Soles: 191-..." value="${escapeHtml(profile.paymentInfo)}" />
        </div>

        <div class="panel" style="margin-top:18px;background:var(--surface-2)">
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px">
            <div>
              <strong style="font-family:var(--font-head);font-size:16px">🎨 Tu propio Logo y Color de Marca ${usage.isPro ? '👑' : '(Koti Pro)'}</strong>
              <p style="margin:4px 0 0;font-size:13px;color:var(--muted)">
                ${usage.isPro ? 'Sube tu logo en PNG/JPG y elige el color corporativo de tus documentos.' : 'Activa Koti Pro para estampar tu propio logo, color corporativo y eliminar el sello de Koti.'}
              </p>
            </div>
            ${
              usage.isPro
                ? `
              <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
                <input type="color" id="biz-color" value="${escapeHtml(profile.brandColor || '#00f0ff')}" title="Color de marca" style="width:44px;height:40px;border:0;background:transparent;cursor:pointer" />
                <label class="btn-sec-export" style="cursor:pointer">
                  📤 Subir Logo
                  <input type="file" id="biz-logo-file" accept="image/*" hidden />
                </label>
                ${profile.logoDataUrl ? `<button type="button" class="btn-sec-export" id="btn-clear-logo">Quitar logo</button>` : ''}
              </div>`
                : `<button type="button" class="send-magic-btn" data-nav="pro">Desbloquear Marca Propia 👑</button>`
            }
          </div>
        </div>

        <div style="margin-top:18px;display:flex;gap:10px;flex-wrap:wrap">
          <button type="button" class="send-magic-btn" id="btn-save-biz">💾 Guardar cambios y volver a cotizar</button>
          <button type="button" class="btn-sec-export" id="btn-export-backup">⬇️ Respaldar mis datos (.json)</button>
          <label class="btn-sec-export" style="cursor:pointer">
            ⬆️ Restaurar respaldo
            <input type="file" id="inp-import-backup" accept="application/json" hidden />
          </label>
        </div>
      </div>
    </section>
  `;
}

function renderProHtml(remainingFree: number): string {
  const waMsg = encodeURIComponent(
    `Hola Xapiensys 👋 Quiero activar *Koti Pro* (mi logo propio + sin marca de agua + cotizaciones ilimitadas). Mi código de equipo es: *${usage.deviceId}*`,
  );
  const waUrl = `https://wa.me/${XAPIENSYS_WA}?text=${waMsg}`;

  return `
    <section class="subview">
      <div class="pro-hero">
        <span class="badge-30s">KOTI PRO · EDICIÓN PROFESIONAL</span>
        <h1 style="font-family:var(--font-head);font-size:clamp(26px,4vw,36px);margin:12px 0 8px;letter-spacing:-0.03em">
          Cotiza con tu propia marca.<br /><span style="color:var(--cyan)">Cierra más trabajos hoy.</span>
        </h1>
        <p style="color:var(--text-soft);max-width:620px;margin:0">
          En el modo gratuito tienes ${FREE_MONTHLY_EXPORTS} envíos libres al mes (${remainingFree} disponibles hoy) con el sello de Koti.
          Con <strong>Koti Pro</strong> tus clientes ven 100% el prestigio de tu propia empresa.
        </p>

        <div class="pro-perks">
          <div class="perk">
            <strong>🏷️ Tu propio Logo HD</strong>
            <span>Estampa el escudo o logo de tu empresa o taller en cada PDF e imagen.</span>
          </div>
          <div class="perk">
            <strong>✨ Cero marca de agua</strong>
            <span>Elimina el pie de Koti/Xapiensys: el documento es 100% marca blanca tuya.</span>
          </div>
          <div class="perk">
            <strong>♾️ Cotizaciones y Recibos ilimitados</strong>
            <span>Sin topes mensuales, con historial completo de montos aprobados y cobrados.</span>
          </div>
        </div>

        <div class="device-box">
          <div>
            <small style="color:var(--muted);display:block;font-size:11.5px">TU CÓDIGO ÚNICO DE EQUIPO</small>
            <strong class="device-code">${escapeHtml(usage.deviceId)}</strong>
          </div>
          <a
            class="btn-wa-share"
            style="text-decoration:none;padding:0 22px;min-height:48px"
            href="${waUrl}"
            target="_blank"
            rel="noopener noreferrer"
          >
            🟢 Activar por Yape / Plin / WhatsApp
          </a>
        </div>

        <div class="panel" style="margin-top:16px;background:rgba(8,9,15,0.75)">
          <label for="inp-pro-key" style="display:block;font-weight:700;font-size:13.5px;margin-bottom:8px">
            🔑 ¿Ya recibiste tu clave de activación Koti Pro?
          </label>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <input
              id="inp-pro-key"
              type="text"
              placeholder="KOTI-XXXX-XXXX-XXXX"
              value="${escapeHtml(usage.proKey)}"
              style="flex:1;min-width:210px;min-height:46px;padding:0 14px;border-radius:12px;border:1px solid var(--border-strong);background:#05060a;font-family:var(--font-head);letter-spacing:0.06em;text-transform:uppercase"
            />
            <button type="button" class="send-magic-btn" id="btn-verify-pro" style="height:46px;padding:0 22px">
              Activar clave
            </button>
          </div>
          ${
            usage.isPro
              ? `<p style="color:var(--wa);font-weight:700;margin:10px 0 0">✅ Licencia verificada: ${escapeHtml(usage.proPlanLabel)}</p>`
              : ''
          }
        </div>
      </div>
    </section>
  `;
}

function canProceedWithExport(): boolean {
  if (usage.isPro) return true;
  if (usage.exportsThisMonth >= FREE_MONTHLY_EXPORTS) {
    activeTab = 'pro';
    renderApp();
    showToast('Has alcanzado tus envíos gratuitos del mes. ¡Activa Koti Pro al instante por WhatsApp!');
    return false;
  }
  return true;
}

function commitExportTracking(): void {
  if (doc.status === 'borrador') doc.status = 'enviada';
  saveCurrentDoc(doc);
  history = upsertHistory(doc);
  usage = recordExportUse(usage);
}

function bindEvents(): void {
  // Navegación entre pestañas
  document.querySelectorAll<HTMLElement>('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const target = btn.dataset.nav as ActiveTab;
      if (target) {
        activeTab = target;
        renderApp();
      }
    });
  });

  document.querySelector<HTMLButtonElement>('#btn-pwa-install')?.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    await deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    const btn = document.querySelector<HTMLButtonElement>('#btn-pwa-install');
    if (btn) btn.hidden = true;
  });

  if (deferredInstallPrompt) {
    const btn = document.querySelector<HTMLButtonElement>('#btn-pwa-install');
    if (btn) btn.hidden = false;
  }

  if (activeTab === 'studio') bindStudioEvents();
  if (activeTab === 'history') bindHistoryEvents();
  if (activeTab === 'business') bindBusinessEvents();
  if (activeTab === 'pro') bindProEvents();
}

function bindStudioEvents(): void {
  const magicInput = document.querySelector<HTMLTextAreaElement>('#magic-input');

  const applyMagicParse = (rawText: string) => {
    const parsed = parseWhatsAppInput(rawText);
    if (!parsed.items.length) {
      showToast('Escribe al menos un servicio con su monto (ej. "Formateo 80")');
      return;
    }
    if (parsed.clientName && !doc.clientName.trim()) {
      doc.clientName = parsed.clientName;
    }
    for (const it of parsed.items) {
      doc.items.push({ id: uid(), ...it });
    }
    saveCurrentDoc(doc);
    renderApp();
    showToast(
      `⚡ ${parsed.items.length} ${parsed.items.length === 1 ? 'servicio agregado' : 'servicios agregados'} al instante`,
    );
  };

  document.querySelector('#btn-parse-magic')?.addEventListener('click', () => {
    if (!magicInput) return;
    applyMagicParse(magicInput.value);
  });

  magicInput?.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && !ev.shiftKey) {
      ev.preventDefault();
      applyMagicParse(magicInput.value);
    }
  });

  // Botón probar ejemplo en 1 clic
  document.querySelector('#btn-fill-demo')?.addEventListener('click', () => {
    const rubroCfg = getRubroConfig(profile.rubro);
    doc.items = [];
    doc.clientName = '';
    applyMagicParse(rubroCfg.examplePrompt);
  });

  // Dictado por voz (Web Speech API)
  document.querySelector('#btn-voice')?.addEventListener('click', () => {
    const SpeechCtor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike }).webkitSpeechRecognition;

    if (!SpeechCtor) {
      showToast('Tu navegador no soporta dictado directo; usa el micrófono de tu teclado.');
      magicInput?.focus();
      return;
    }

    if (isListening && recognition) {
      recognition.stop();
      return;
    }

    recognition = new SpeechCtor();
    recognition.lang = 'es-PE';
    recognition.continuous = false;
    recognition.interimResults = false;
    isListening = true;
    document.querySelector('#btn-voice')?.classList.add('is-listening');
    showToast('🎙️ Escuchando… dicta tus servicios y precios con naturalidad');

    recognition.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript ?? '';
      if (transcript && magicInput) {
        magicInput.value = transcript;
        applyMagicParse(transcript);
      }
    };
    recognition.onerror = () => {
      isListening = false;
      document.querySelector('#btn-voice')?.classList.remove('is-listening');
    };
    recognition.onend = () => {
      isListening = false;
      document.querySelector('#btn-voice')?.classList.remove('is-listening');
    };
    recognition.start();
  });

  // Selector de Rubro
  document.querySelectorAll<HTMLButtonElement>('[data-rubro]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextRubro = btn.dataset.rubro as RubroId;
      const prevCfg = getRubroConfig(profile.rubro);
      const nextCfg = getRubroConfig(nextRubro);
      profile.rubro = nextRubro;
      if (!profile.tagline || profile.tagline === prevCfg.defaultTagline) {
        profile.tagline = nextCfg.defaultTagline;
      }
      if (!doc.warrantyText || doc.warrantyText === prevCfg.defaultWarranty) {
        doc.warrantyText = nextCfg.defaultWarranty;
      }
      saveProfile(profile);
      saveCurrentDoc(doc);
      renderApp();
    });
  });

  // Chips de 1 toque
  document.querySelectorAll<HTMLButtonElement>('[data-preset-label]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const label = btn.dataset.presetLabel ?? 'Servicio';
      const price = Number.parseFloat(btn.dataset.presetPrice ?? '0') || 0;
      const existing = doc.items.find(
        (i) => i.description.toLowerCase() === label.toLowerCase() && i.unitPrice === price,
      );
      if (existing) {
        existing.qty += 1;
      } else {
        doc.items.push({ id: uid(), description: label, qty: 1, unitPrice: price });
      }
      saveCurrentDoc(doc);
      renderApp();
    });
  });

  // Modo Cotización / Recibo
  document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextMode = btn.dataset.mode as DocMode;
      syncDocModeCode(nextMode);
      saveCurrentDoc(doc);
      renderApp();
    });
  });

  // Nueva cotización limpia
  document.querySelector('#btn-new-doc')?.addEventListener('click', () => {
    if (doc.items.length > 0) {
      history = upsertHistory(doc);
      profile.nextNumber = (profile.nextNumber || 1) + 1;
      saveProfile(profile);
    }
    doc = createBlankQuote(profile);
    saveCurrentDoc(doc);
    renderApp();
    showToast(`📄 Nueva ${doc.code} lista`);
  });

  // Inputs en línea sin perder el foco del teclado
  const bindInlineInput = (selector: string, updater: (val: string) => void) => {
    const el = document.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(selector);
    el?.addEventListener('input', () => {
      updater(el.value);
      saveCurrentDoc(doc);
      updateLiveTotalBadges();
      scheduleCanvasRefresh(false);
    });
  };

  bindInlineInput('#inp-client', (v) => (doc.clientName = v));
  bindInlineInput('#inp-project', (v) => (doc.projectTitle = v));
  bindInlineInput('#inp-wa-phone', (v) => (doc.clientPhone = v));
  bindInlineInput('#sel-tax', (v) => (doc.taxMode = v as TaxMode));
  bindInlineInput('#inp-discount', (v) => (doc.discount = Math.max(0, Number.parseFloat(v) || 0)));
  bindInlineInput('#inp-validity', (v) => (doc.validityDays = Math.max(1, Number.parseInt(v, 10) || 7)));
  bindInlineInput('#inp-warranty', (v) => (doc.warrantyText = v));
  bindInlineInput('#inp-terms', (v) => (doc.paymentTerms = v));
  bindInlineInput('#inp-notes', (v) => (doc.notes = v));

  // Agregar fila manual
  document.querySelector('#btn-add-blank')?.addEventListener('click', () => {
    doc.items.push({ id: uid(), description: 'Nuevo servicio', qty: 1, unitPrice: 50 });
    saveCurrentDoc(doc);
    renderApp();
  });

  // Edición de filas de ítems
  document.querySelectorAll<HTMLElement>('[data-item-id]').forEach((row) => {
    const id = row.dataset.itemId!;
    const item = doc.items.find((x) => x.id === id);
    if (!item) return;

    row.querySelector<HTMLInputElement>('[data-field="desc"]')?.addEventListener('input', (e) => {
      item.description = (e.currentTarget as HTMLInputElement).value;
      saveCurrentDoc(doc);
      scheduleCanvasRefresh(false);
    });

    row.querySelector<HTMLInputElement>('[data-field="price"]')?.addEventListener('input', (e) => {
      item.unitPrice = Math.max(0, Number.parseFloat((e.currentTarget as HTMLInputElement).value) || 0);
      saveCurrentDoc(doc);
      updateLiveTotalBadges();
      scheduleCanvasRefresh(false);
    });

    row.querySelectorAll<HTMLButtonElement>('[data-qty-delta]').forEach((qbtn) => {
      qbtn.addEventListener('click', () => {
        const delta = Number.parseInt(qbtn.dataset.qtyDelta!, 10);
        item.qty = Math.max(1, item.qty + delta);
        const span = row.querySelector('[data-qty-val]');
        if (span) span.textContent = String(item.qty);
        saveCurrentDoc(doc);
        updateLiveTotalBadges();
        scheduleCanvasRefresh(false);
      });
    });

    row.querySelector<HTMLButtonElement>('[data-del-item]')?.addEventListener('click', () => {
      doc.items = doc.items.filter((x) => x.id !== id);
      saveCurrentDoc(doc);
      renderApp();
    });

    row.querySelector<HTMLButtonElement>('[data-star-item]')?.addEventListener('click', () => {
      if (!item.description.trim()) return;
      const exists = profile.customPresets.some(
        (p) => p.label.toLowerCase() === item.description.trim().toLowerCase(),
      );
      if (!exists) {
        profile.customPresets.unshift({
          id: uid(),
          label: item.description.trim(),
          price: item.unitPrice,
        });
        saveProfile(profile);
        renderApp();
        showToast('⭐ Guardado en tus botones rápidos');
      } else {
        showToast('Este ítem ya está en tus botones rápidos');
      }
    });
  });

  // Selector de temas visuales
  document.querySelectorAll<HTMLButtonElement>('[data-theme]').forEach((sw) => {
    sw.addEventListener('click', () => {
      doc.theme = sw.dataset.theme as ThemeId;
      saveCurrentDoc(doc);
      document.querySelectorAll('[data-theme]').forEach((b) => b.classList.remove('is-selected'));
      sw.classList.add('is-selected');
      scheduleCanvasRefresh(true);
    });
  });

  // Acciones de exportación y envío por WhatsApp
  const fileBaseName = () => {
    const cleanClient = (doc.clientName || 'Cliente')
      .trim()
      .replace(/[^a-zA-Z0-9ÁÉÍÓÚÑáéíóúñ]+/g, '-')
      .replace(/^-|-$/g, '');
    return `${doc.code}-${cleanClient || 'Koti'}`;
  };

  const handleShareWhatsApp = async () => {
    if (doc.items.length === 0) {
      showToast('Agrega al menos un servicio antes de enviar tu cotización');
      return;
    }
    if (!canProceedWithExport()) return;

    const canvas = await renderDocumentToCanvas(doc, profile, usage.isPro, { format: 'card' });
    const pngBlob = await canvasToBlob(canvas, 'image/png');
    const file = new File([pngBlob], `${fileBaseName()}.png`, { type: 'image/png' });
    const summaryText = buildWhatsAppSummaryText(
      doc,
      profile.businessName || profile.ownerName || 'Nuestro servicio',
      symbol(),
      usage.isPro,
    );

    commitExportTracking();

    // 0. En el APK nativo de Android: puente directo con FileProvider hacia WhatsApp
    if (await tryAndroidBridgeShare(pngBlob, `${fileBaseName()}.png`, summaryText)) {
      renderApp();
      return;
    }

    // 1. En celulares compatibles con Web Share API de archivos: abre WhatsApp directo con la imagen adjunta
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({
          files: [file],
          title: `${doc.code} · ${doc.clientName || 'Cotización'}`,
          text: summaryText,
        });
        renderApp();
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }

    // 2. En PC / Escritorio: copia la imagen HD al portapapeles (lista para Ctrl+V) y abre WhatsApp con el resumen
    let copiedImage = false;
    if (navigator.clipboard && 'ClipboardItem' in window) {
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
        copiedImage = true;
      } catch {
        copiedImage = false;
      }
    }

    if (!copiedImage) {
      triggerDownload(pngBlob, `${fileBaseName()}.png`);
    }

    const digits = doc.clientPhone.replace(/\D/g, '');
    const cleanTargetPhone = digits.length === 9 ? `51${digits}` : digits;
    const waHref = cleanTargetPhone
      ? `https://wa.me/${cleanTargetPhone}?text=${encodeURIComponent(summaryText)}`
      : `https://api.whatsapp.com/send?text=${encodeURIComponent(summaryText)}`;

    window.open(waHref, '_blank', 'noopener,noreferrer');
    renderApp();
    showToast(
      copiedImage
        ? '✅ ¡Tarjeta HD copiada! Presiona Ctrl+V en el chat de WhatsApp para pegarla'
        : '✅ Tarjeta descargada y resumen abierto en WhatsApp',
    );
  };

  document.querySelector('#btn-share-wa')?.addEventListener('click', () => void handleShareWhatsApp());
  document.querySelector('#btn-mobile-wa')?.addEventListener('click', () => void handleShareWhatsApp());

  document.querySelector('#btn-jump-preview')?.addEventListener('click', () => {
    document.querySelector('#preview-section')?.scrollIntoView({ behavior: 'smooth' });
  });

  document.querySelector('#btn-dl-png')?.addEventListener('click', async () => {
    if (doc.items.length === 0) {
      showToast('Agrega al menos un servicio primero');
      return;
    }
    if (!canProceedWithExport()) return;
    const canvas = await renderDocumentToCanvas(doc, profile, usage.isPro, { format: 'card' });
    const blob = await canvasToBlob(canvas, 'image/png');
    commitExportTracking();
    triggerDownload(blob, `${fileBaseName()}.png`);
    renderApp();
    showToast('🖼️ Imagen HD descargada');
  });

  document.querySelector('#btn-dl-pdf')?.addEventListener('click', async () => {
    if (doc.items.length === 0) {
      showToast('Agrega al menos un servicio primero');
      return;
    }
    if (!canProceedWithExport()) return;
    const pdfBlob = await renderDocumentToPdfBlob(doc, profile, usage.isPro);
    commitExportTracking();
    triggerDownload(pdfBlob, `${fileBaseName()}.pdf`);
    renderApp();
    showToast('📄 PDF A4 profesional descargado');
  });

  document.querySelector('#btn-copy-img')?.addEventListener('click', async () => {
    if (doc.items.length === 0) {
      showToast('Agrega al menos un servicio primero');
      return;
    }
    if (!canProceedWithExport()) return;
    const canvas = await renderDocumentToCanvas(doc, profile, usage.isPro, { format: 'card' });
    const blob = await canvasToBlob(canvas, 'image/png');
    if (navigator.clipboard && 'ClipboardItem' in window) {
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        commitExportTracking();
        renderApp();
        showToast('📋 ¡Tarjeta HD copiada! Pégala con Ctrl+V en WhatsApp');
        return;
      } catch {
        // Fallback a descarga
      }
    }
    commitExportTracking();
    triggerDownload(blob, `${fileBaseName()}.png`);
    renderApp();
    showToast('🖼️ Tarjeta HD guardada');
  });
}

function bindHistoryEvents(): void {
  document.querySelectorAll<HTMLSelectElement>('[data-hist-status]').forEach((sel) => {
    sel.addEventListener('change', () => {
      const id = sel.dataset.histStatus!;
      const target = history.find((h) => h.id === id);
      if (target) {
        target.status = sel.value as QuoteStatus;
        history = upsertHistory(target);
        if (doc.id === id) {
          doc.status = target.status;
          saveCurrentDoc(doc);
        }
        renderApp();
      }
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-open-hist]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const found = history.find((h) => h.id === btn.dataset.openHist);
      if (found) {
        doc = structuredClone(found);
        saveCurrentDoc(doc);
        activeTab = 'studio';
        renderApp();
      }
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-dup-hist]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const found = history.find((h) => h.id === btn.dataset.dupHist);
      if (found) {
        profile.nextNumber = (profile.nextNumber || 1) + 1;
        saveProfile(profile);
        const num = String(profile.nextNumber).padStart(3, '0');
        doc = {
          ...structuredClone(found),
          id: uid(),
          code: `${found.mode === 'recibo' ? 'REC' : 'COT'}-${num}`,
          status: 'borrador',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        saveCurrentDoc(doc);
        activeTab = 'studio';
        renderApp();
        showToast(`📋 Duplicada como ${doc.code}`);
      }
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-del-hist]').forEach((btn) => {
    btn.addEventListener('click', () => {
      history = deleteFromHistory(btn.dataset.delHist!);
      renderApp();
    });
  });
}

function bindBusinessEvents(): void {
  const collectBizFields = () => {
    profile.businessName = document.querySelector<HTMLInputElement>('#biz-name')?.value ?? '';
    profile.tagline = document.querySelector<HTMLInputElement>('#biz-tagline')?.value ?? '';
    profile.phone = document.querySelector<HTMLInputElement>('#biz-phone')?.value ?? '';
    profile.documentId = document.querySelector<HTMLInputElement>('#biz-doc')?.value ?? '';
    profile.currency = (document.querySelector<HTMLSelectElement>('#biz-currency')?.value ?? 'PEN') as CurrencyCode;
    profile.address = document.querySelector<HTMLInputElement>('#biz-address')?.value ?? '';
    profile.paymentInfo = document.querySelector<HTMLInputElement>('#biz-pay')?.value ?? '';
    const colorEl = document.querySelector<HTMLInputElement>('#biz-color');
    if (colorEl) profile.brandColor = colorEl.value;
    saveProfile(profile);
  };

  document.querySelector('#btn-save-biz')?.addEventListener('click', () => {
    collectBizFields();
    activeTab = 'studio';
    renderApp();
    showToast('✅ Datos de tu negocio actualizados');
  });

  document.querySelector<HTMLInputElement>('#biz-logo-file')?.addEventListener('change', (ev) => {
    const file = (ev.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    collectBizFields();
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 256;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
        profile.logoDataUrl = c.toDataURL('image/png');
        saveProfile(profile);
        renderApp();
        showToast('🎨 Logo cargado correctamente');
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });

  document.querySelector('#btn-clear-logo')?.addEventListener('click', () => {
    collectBizFields();
    profile.logoDataUrl = '';
    saveProfile(profile);
    renderApp();
  });

  document.querySelector('#btn-export-backup')?.addEventListener('click', () => {
    collectBizFields();
    const payload = JSON.stringify({ profile, history, exportedAt: new Date().toISOString() }, null, 2);
    triggerDownload(new Blob([payload], { type: 'application/json' }), 'koti-respaldo.json');
    showToast('⬇️ Copia de respaldo descargada');
  });

  document.querySelector<HTMLInputElement>('#inp-import-backup')?.addEventListener('change', (ev) => {
    const file = (ev.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    file.text().then((txt) => {
      try {
        const data = JSON.parse(txt) as { profile?: BusinessProfile; history?: QuoteDocument[] };
        if (data.profile) {
          profile = { ...profile, ...data.profile };
          saveProfile(profile);
        }
        if (Array.isArray(data.history)) {
          for (const h of data.history) history = upsertHistory(h);
        }
        renderApp();
        showToast('✅ Respaldo restaurado correctamente');
      } catch {
        showToast('Archivo de respaldo no válido');
      }
    });
  });
}

function bindProEvents(): void {
  document.querySelector('#btn-verify-pro')?.addEventListener('click', () => {
    const raw = document.querySelector<HTMLInputElement>('#inp-pro-key')?.value ?? '';
    const check = verifyProLicense(usage.deviceId, raw);
    if (check.valid) {
      usage.isPro = true;
      usage.proKey = raw.trim().toUpperCase();
      usage.proPlanLabel = check.label;
      saveUsage(usage);
      renderApp();
      showToast('🎉 ¡Koti Pro activado! Marca propia e ilimitado desbloqueados');
    } else {
      showToast('Clave no válida para este equipo. Verifica tu código con Xapiensys por WhatsApp.');
    }
  });
}

interface KotiAndroidBridge {
  shareFile(base64: string, mimeType: string, fileName: string, text: string): boolean;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onloadend = () => {
      const s = String(r.result || '');
      resolve(s.includes(',') ? s.split(',')[1] : s);
    };
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}

async function tryAndroidBridgeShare(blob: Blob, filename: string, caption = ''): Promise<boolean> {
  const bridge = (window as unknown as { KotiAndroid?: KotiAndroidBridge }).KotiAndroid;
  if (!bridge || typeof bridge.shareFile !== 'function') return false;
  try {
    const b64 = await blobToBase64(blob);
    return bridge.shareFile(b64, blob.type || 'application/octet-stream', filename, caption);
  } catch {
    return false;
  }
}

function triggerDownload(blob: Blob, filename: string): void {
  void tryAndroidBridgeShare(blob, filename, '').then((handled) => {
    if (handled) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  });
}

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferredInstallPrompt: BeforeInstallPromptEvent | null = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e as BeforeInstallPromptEvent;
  const installBtn = document.querySelector<HTMLButtonElement>('#btn-pwa-install');
  if (installBtn) installBtn.hidden = false;
});

// Registrar Service Worker para funcionamiento offline e instalación PWA
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

renderApp();

if (new URLSearchParams(location.search).get('instalar') === 'android') {
  window.setTimeout(() => {
    showToast('📲 Toca "Instalar App" arriba o el menú ⋮ → Instalar aplicación en tu Android');
  }, 500);
}
