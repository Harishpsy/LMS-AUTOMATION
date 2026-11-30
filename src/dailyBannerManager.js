const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.join(__dirname, '..');
const DEFAULT_IMAGES_DIR = path.join(ROOT_DIR, 'Templates', 'Daily', 'extracted_assets', 'images');
const CUSTOM_BANNERS_DIR = path.join(ROOT_DIR, 'Templates', 'Daily', 'custom_banners');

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
  const candidates = [slot.defaultFile, ...(slot.defaultAlt || [])];
  for (const fileName of candidates) {
    const candidate = path.join(DEFAULT_IMAGES_DIR, fileName);
    if (fs.existsSync(candidate)) {
      const ext = path.extname(fileName).toLowerCase();
      return { filePath: candidate, ext, mime: MIME_BY_EXT[ext] || 'image/jpeg' };
    }
  }
  return null;
}

function resolveBannerFile(slotId) {
  const slot = getBannerSlot(slotId);
  const custom = findCustomBannerFile(slot.id);
  if (custom) {
    return { ...custom, isCustom: true, slot };
  }
  const def = findDefaultBannerFile(slot);
  if (def) {
    return { ...def, isCustom: false, slot };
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
      isCustom: resolved ? resolved.isCustom : false,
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

/**
 * Applies any custom promotion banners into an in-memory AdmZip of the Daily DOCX template.
 */
function applyCustomBannersToDocxZip(zip) {
  let relsXml = zip.readAsText('word/_rels/document.xml.rels') || '';
  let contentTypesXml = zip.readAsText('[Content_Types].xml') || '';
  let relsChanged = false;
  let ctChanged = false;

  for (const slot of DAILY_BANNER_SLOTS) {
    const resolved = resolveBannerFile(slot.id);
    if (!resolved || !resolved.isCustom) continue;

    const imgBuf = fs.readFileSync(resolved.filePath);
    const customMediaRel = `media/custom_${slot.id}${resolved.ext}`;
    const zipMediaPath = `word/${customMediaRel}`;

    if (zip.getEntry(zipMediaPath)) {
      zip.updateFile(zipMediaPath, imgBuf);
    } else {
      zip.addFile(zipMediaPath, imgBuf);
    }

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

    const extNoDot = resolved.ext.slice(1);
    if (contentTypesXml && !new RegExp(`Extension="${extNoDot}"`, 'i').test(contentTypesXml)) {
      contentTypesXml = contentTypesXml.replace(
        '</Types>',
        `<Default Extension="${extNoDot}" ContentType="${resolved.mime}"/></Types>`
      );
      ctChanged = true;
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
  applyCustomBannersToDocxZip
};
