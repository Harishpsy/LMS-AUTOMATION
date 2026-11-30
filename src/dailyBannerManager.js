const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');

const ROOT_DIR = path.join(__dirname, '..');
const DEFAULT_IMAGES_DIR = path.join(ROOT_DIR, 'Templates', 'Daily', 'extracted_assets', 'images');
const ORIGINAL_IMAGES_DIR = path.join(ROOT_DIR, 'Templates', 'Daily', 'extracted_assets', 'originals');
const CUSTOM_BANNERS_DIR = path.join(ROOT_DIR, 'Templates', 'Daily', 'custom_banners');
const PROMOTED_META_PATH = path.join(CUSTOM_BANNERS_DIR, 'promoted.json');
const SAMPLE_TEMPLATE_DOCX = path.join(ROOT_DIR, 'Templates', 'Daily', 'Current Affairs Q&A PDF November 7,8&9 2026 by Affairscloud.docx');

const ALLOWED_EXTS = ['.png', '.jpg', '.jpeg', '.webp'];

const MIME_BY_EXT = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp'
};

const DAILY_BANNER_SLOTS = [
  {
    id: 'banner1',
    index: 0,
    label: 'Side Banner 1 (After Q1)',
    defaultFile: 'image5.jpg',
    defaultAlt: ['image5.jpeg', 'image5.png'],
    templateMedia: 'media/image5.jpg',
    rId: 'rId17'
  },
  {
    id: 'banner2',
    index: 1,
    label: 'Side Banner 2 (After Q3)',
    defaultFile: 'image6.jpeg',
    defaultAlt: ['image6.jpg', 'image6.png'],
    templateMedia: 'media/image6.jpeg',
    rId: 'rId24'
  },
  {
    id: 'banner3',
    index: 2,
    label: 'Side Banner 3 (After Q5)',
    defaultFile: 'image7.jpeg',
    defaultAlt: ['image7.jpg', 'image7.png'],
    templateMedia: 'media/image7.jpeg',
    rId: 'rId25'
  },
  {
    id: 'closing',
    index: 3,
    label: 'Closing Banner (Bottom)',
    defaultFile: 'image8.jpeg',
    defaultAlt: ['image8.jpg', 'image8.png'],
    templateMedia: 'media/image8.jpeg',
    rId: 'rId27'
  },
  {
    id: 'extraBeforeLast',
    index: 4,
    label: 'Extra Page (Before Last Page)',
    optional: true,
    defaultFile: '',
    defaultAlt: [],
    templateMedia: '',
    rId: ''
  },
  {
    id: 'lastPage',
    index: 5,
    label: 'Last Page (Back Cover)',
    defaultFile: 'image9.png',
    defaultAlt: ['image9.jpg', 'image9.jpeg'],
    templateMedia: 'media/image9.png',
    rId: 'rId29'
  }
];

function getBannerSlot(slotId) {
  const slot = DAILY_BANNER_SLOTS.find(s => s.id === slotId);
  if (!slot) {
    throw new Error(`Invalid banner slot: ${slotId}`);
  }
  return slot;
}

function findCustomBannerFile(slotId) {
  if (!fs.existsSync(CUSTOM_BANNERS_DIR)) return null;
  for (const ext of ALLOWED_EXTS) {
    const candidate = path.join(CUSTOM_BANNERS_DIR, `${slotId}${ext}`);
    if (fs.existsSync(candidate)) {
      return { filePath: candidate, ext, mime: MIME_BY_EXT[ext] };
    }
  }
  return null;
}

function findDefaultBannerFile(slot) {
  if (slot.optional) return null;
  const candidates = [slot.defaultFile, ...(slot.defaultAlt || [])].filter(Boolean);
  for (const fileName of candidates) {
    const candidate = path.join(DEFAULT_IMAGES_DIR, fileName);
    if (fs.existsSync(candidate)) {
      const ext = path.extname(fileName).toLowerCase();
      return { filePath: candidate, ext, mime: MIME_BY_EXT[ext] || 'image/jpeg' };
    }
  }
  return null;
}

function readPromotedMap() {
  try {
    if (fs.existsSync(PROMOTED_META_PATH)) {
      return JSON.parse(fs.readFileSync(PROMOTED_META_PATH, 'utf-8')) || {};
    }
  } catch {}
  return {};
}

function writePromotedMap(map) {
  if (!fs.existsSync(CUSTOM_BANNERS_DIR)) {
    fs.mkdirSync(CUSTOM_BANNERS_DIR, { recursive: true });
  }
  fs.writeFileSync(PROMOTED_META_PATH, JSON.stringify(map, null, 2), 'utf-8');
}

function resolveBannerFile(slotId) {
  const slot = getBannerSlot(slotId);
  const custom = findCustomBannerFile(slot.id);
  if (custom) {
    return { ...custom, isCustom: true, isPromotedDefault: false, slot };
  }
  const def = findDefaultBannerFile(slot);
  if (def) {
    const promoted = readPromotedMap();
    return { ...def, isCustom: false, isPromotedDefault: Boolean(promoted[slot.id]), slot };
  }
  return null;
}

function listDailyBanners() {
  return DAILY_BANNER_SLOTS.map(slot => {
    const resolved = resolveBannerFile(slot.id);
    const mtimeMs = resolved ? Math.floor(fs.statSync(resolved.filePath).mtimeMs) : 0;
    return {
      id: slot.id,
      index: slot.index,
      label: slot.label,
      optional: Boolean(slot.optional),
      isCustom: resolved ? resolved.isCustom : false,
      isPromotedDefault: resolved ? resolved.isPromotedDefault : false,
      exists: Boolean(resolved),
      fileName: resolved ? path.basename(resolved.filePath) : '',
      mime: resolved ? resolved.mime : '',
      previewUrl: resolved ? `/api/pdf-gen/daily-banners/${slot.id}/image?v=${mtimeMs}` : ''
    };
  });
}

function getBannerDataUri(slotId) {
  const resolved = resolveBannerFile(slotId);
  if (!resolved) return '';
  const b64 = fs.readFileSync(resolved.filePath).toString('base64');
  return `data:${resolved.mime};base64,${b64}`;
}

function removeCustomBannerFiles(slotId) {
  if (!fs.existsSync(CUSTOM_BANNERS_DIR)) return;
  for (const ext of ALLOWED_EXTS) {
    const candidate = path.join(CUSTOM_BANNERS_DIR, `${slotId}${ext}`);
    if (fs.existsSync(candidate)) {
      fs.unlinkSync(candidate);
    }
  }
}

function replaceBanner(slotId, buffer, ext) {
  const slot = getBannerSlot(slotId);
  const normExt = String(ext || '').toLowerCase();
  if (!ALLOWED_EXTS.includes(normExt)) {
    throw new Error(`Unsupported image format "${ext}". Allowed: PNG, JPG, JPEG, WEBP.`);
  }
  if (!buffer || !buffer.length) {
    throw new Error('Uploaded image file is empty.');
  }

  if (!fs.existsSync(CUSTOM_BANNERS_DIR)) {
    fs.mkdirSync(CUSTOM_BANNERS_DIR, { recursive: true });
  }
  removeCustomBannerFiles(slot.id);

  const destPath = path.join(CUSTOM_BANNERS_DIR, `${slot.id}${normExt}`);
  fs.writeFileSync(destPath, buffer);
  return listDailyBanners().find(b => b.id === slot.id);
}

function resetBanner(slotId) {
  const slot = getBannerSlot(slotId);
  removeCustomBannerFiles(slot.id);
  return listDailyBanners().find(b => b.id === slot.id);
}

function findOriginalBackupFile(slot) {
  if (!fs.existsSync(ORIGINAL_IMAGES_DIR)) return null;
  for (const name of [slot.defaultFile, ...(slot.defaultAlt || [])]) {
    const p = path.join(ORIGINAL_IMAGES_DIR, name);
    if (fs.existsSync(p)) return { filePath: p, fileName: name };
  }
  return null;
}

function makeBannerDefault(slotId) {
  const slot = getBannerSlot(slotId);
  if (slot.optional) {
    throw new Error(`"${slot.label}" is an optional page and does not have a default image.`);
  }
  const custom = findCustomBannerFile(slot.id);
  if (!custom) {
    throw new Error(`No custom image found for ${slot.label} to make default.`);
  }

  if (!fs.existsSync(DEFAULT_IMAGES_DIR)) {
    fs.mkdirSync(DEFAULT_IMAGES_DIR, { recursive: true });
  }

  // Backup original default once before overwriting
  if (!findOriginalBackupFile(slot)) {
    const currentDef = findDefaultBannerFile(slot);
    if (currentDef) {
      if (!fs.existsSync(ORIGINAL_IMAGES_DIR)) {
        fs.mkdirSync(ORIGINAL_IMAGES_DIR, { recursive: true });
      }
      fs.copyFileSync(currentDef.filePath, path.join(ORIGINAL_IMAGES_DIR, path.basename(currentDef.filePath)));
    }
  }

  const baseName = path.basename(slot.defaultFile, path.extname(slot.defaultFile));
  for (const oldName of [slot.defaultFile, ...(slot.defaultAlt || [])]) {
    const oldPath = path.join(DEFAULT_IMAGES_DIR, oldName);
    if (fs.existsSync(oldPath)) {
      fs.unlinkSync(oldPath);
    }
  }

  const newDefaultPath = path.join(DEFAULT_IMAGES_DIR, `${baseName}${custom.ext}`);
  fs.copyFileSync(custom.filePath, newDefaultPath);
  removeCustomBannerFiles(slot.id);

  const promoted = readPromotedMap();
  promoted[slot.id] = true;
  writePromotedMap(promoted);

  return listDailyBanners().find(b => b.id === slot.id);
}

function restoreOriginalBanner(slotId) {
  const slot = getBannerSlot(slotId);
  if (slot.optional) {
    return resetBanner(slotId);
  }
  const orig = findOriginalBackupFile(slot);

  if (!fs.existsSync(DEFAULT_IMAGES_DIR)) {
    fs.mkdirSync(DEFAULT_IMAGES_DIR, { recursive: true });
  }
  for (const oldName of [slot.defaultFile, ...(slot.defaultAlt || [])]) {
    const oldPath = path.join(DEFAULT_IMAGES_DIR, oldName);
    if (fs.existsSync(oldPath)) {
      fs.unlinkSync(oldPath);
    }
  }

  if (orig) {
    fs.copyFileSync(orig.filePath, path.join(DEFAULT_IMAGES_DIR, orig.fileName));
  } else if (fs.existsSync(SAMPLE_TEMPLATE_DOCX)) {
    // Fallback: extract untouched original directly from the sample template DOCX
    const zip = new AdmZip(SAMPLE_TEMPLATE_DOCX);
    const entry = zip.getEntry(`word/${slot.templateMedia}`);
    if (!entry) {
      throw new Error(`Original backup not found for ${slot.label}.`);
    }
    const buf = entry.getData();
    fs.writeFileSync(path.join(DEFAULT_IMAGES_DIR, slot.defaultFile), buf);
    if (!fs.existsSync(ORIGINAL_IMAGES_DIR)) {
      fs.mkdirSync(ORIGINAL_IMAGES_DIR, { recursive: true });
    }
    fs.writeFileSync(path.join(ORIGINAL_IMAGES_DIR, slot.defaultFile), buf);
  } else {
    throw new Error(`Original backup not found for ${slot.label}.`);
  }

  removeCustomBannerFiles(slot.id);

  const promoted = readPromotedMap();
  delete promoted[slot.id];
  writePromotedMap(promoted);

  return listDailyBanners().find(b => b.id === slot.id);
}

/**
 * Applies any custom promotion banners into an in-memory AdmZip of the Daily DOCX template.
 */
function applyCustomBannersToDocxZip(zip) {
  let relsXml = zip.readAsText('word/_rels/document.xml.rels') || '';
  let contentTypesXml = zip.readAsText('[Content_Types].xml') || '';
  let relsChanged = false;
  let ctChanged = false;

  function ensureContentType(ext, mime) {
    const extNoDot = ext.slice(1);
    if (contentTypesXml && !new RegExp(`Extension="${extNoDot}"`, 'i').test(contentTypesXml)) {
      contentTypesXml = contentTypesXml.replace(
        '</Types>',
        `<Default Extension="${extNoDot}" ContentType="${mime}"/></Types>`
      );
      ctChanged = true;
    }
  }

  function writeMediaToZip(zipMediaPath, imgBuf) {
    if (zip.getEntry(zipMediaPath)) {
      zip.updateFile(zipMediaPath, imgBuf);
    } else {
      zip.addFile(zipMediaPath, imgBuf);
    }
  }

  for (const slot of DAILY_BANNER_SLOTS) {
    if (slot.optional || !slot.rId) continue;
    const resolved = resolveBannerFile(slot.id);
    if (!resolved || (!resolved.isCustom && !resolved.isPromotedDefault)) continue;

    const imgBuf = fs.readFileSync(resolved.filePath);
    const customMediaRel = `media/custom_${slot.id}${resolved.ext}`;
    writeMediaToZip(`word/${customMediaRel}`, imgBuf);

    const rIdPattern = new RegExp(`(<Relationship\\b[^>]*\\bId="${slot.rId}"[^>]*\\bTarget=")[^"]*(")`, 'i');
    if (rIdPattern.test(relsXml)) {
      relsXml = relsXml.replace(rIdPattern, `$1${customMediaRel}$2`);
      relsChanged = true;
    } else {
      // Fallback: overwrite the original template media path directly
      const origZipPath = `word/${slot.templateMedia}`;
      if (zip.getEntry(origZipPath)) {
        zip.updateFile(origZipPath, imgBuf);
      }
    }

    ensureContentType(resolved.ext, resolved.mime);
  }

  // Insert optional Extra Page (Before Last Page) into DOCX right before Back Cover (rId29)
  const extraResolved = resolveBannerFile('extraBeforeLast');
  if (extraResolved && extraResolved.isCustom) {
    let docXml = zip.readAsText('word/document.xml') || '';
    const lastPageRId = 'rId29';
    const rIdPos = docXml.indexOf(lastPageRId);
    if (rIdPos !== -1) {
      // Find the enclosing <w:p> (matching <w:p> or <w:p ...>, not <w:pPr>)
      let pStart = -1;
      const pTagRegex = /<w:p(?:\s|>)/g;
      let m;
      while ((m = pTagRegex.exec(docXml)) !== null) {
        if (m.index > rIdPos) break;
        pStart = m.index;
      }
      const pEnd = docXml.indexOf('</w:p>', rIdPos);
      if (pStart !== -1 && pEnd !== -1) {
        const backCoverPara = docXml.slice(pStart, pEnd + 6);
        const extraRId = 'rIdExtraBeforeLast';
        const customMediaRel = `media/custom_extraBeforeLast${extraResolved.ext}`;
        const imgBuf = fs.readFileSync(extraResolved.filePath);

        writeMediaToZip(`word/${customMediaRel}`, imgBuf);
        ensureContentType(extraResolved.ext, extraResolved.mime);

        const imgRelTag = `<Relationship Id="${extraRId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${customMediaRel}"/>`;
        if (!relsXml.includes(`Id="${extraRId}"`)) {
          relsXml = relsXml.replace('</Relationships>', `${imgRelTag}</Relationships>`);
        } else {
          relsXml = relsXml.replace(
            new RegExp(`(<Relationship\\b[^>]*\\bId="${extraRId}"[^>]*\\bTarget=")[^"]*(")`, 'i'),
            `$1${customMediaRel}$2`
          );
        }
        relsChanged = true;

        const ensurePageBreakBefore = (paraXml) => {
          if (paraXml.includes('<w:pageBreakBefore')) return paraXml;
          if (paraXml.includes('<w:pPr>')) {
            return paraXml.replace('<w:pPr>', '<w:pPr><w:pageBreakBefore/>');
          }
          return paraXml.replace(/(<w:p(?:\s[^>]*)?>)/, '$1<w:pPr><w:pageBreakBefore/></w:pPr>');
        };

        let extraPara = backCoverPara
          .replace(new RegExp(lastPageRId, 'g'), extraRId)
          .replace(/\bid="881095318"/g, 'id="881095319"')
          .replace(/\bname="Picture 20"/g, 'name="Picture 21"')
          .replace(/<w:bookmarkEnd\b[^>]*\/>/g, '');

        extraPara = ensurePageBreakBefore(extraPara);
        const updatedBackCoverPara = ensurePageBreakBefore(backCoverPara);

        docXml = docXml.slice(0, pStart) + extraPara + updatedBackCoverPara + docXml.slice(pEnd + 6);
        zip.updateFile('word/document.xml', Buffer.from(docXml, 'utf-8'));
      }
    }
  }

  if (relsChanged) {
    zip.updateFile('word/_rels/document.xml.rels', Buffer.from(relsXml, 'utf-8'));
  }
  if (ctChanged) {
    zip.updateFile('[Content_Types].xml', Buffer.from(contentTypesXml, 'utf-8'));
  }
}

module.exports = {
  DAILY_BANNER_SLOTS,
  getBannerSlot,
  resolveBannerFile,
  listDailyBanners,
  getBannerDataUri,
  replaceBanner,
  resetBanner,
  makeBannerDefault,
  restoreOriginalBanner,
  applyCustomBannersToDocxZip
};
