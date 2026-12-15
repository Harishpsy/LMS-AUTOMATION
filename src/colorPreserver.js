const AdmZip = require('adm-zip');

/**
 * Preprocesses word/document.xml inside a .docx buffer to preserve inline text colors
 * by wrapping colored runs into standard styled spans before Mammoth parses it.
 */
function preserveDocxColors(docxPath) {
  const zip = new AdmZip(docxPath);
  let docXml = zip.readAsText('word/document.xml');

  // Match each <w:r> run that contains a <w:color w:val="HEX"/> and wrap its text in markers
  // E.g. <w:color w:val="0000ff"/> or <w:color w:val="ff0000"/> or <w:color w:val="339966"/>
  const colorMap = {
    '0000ff': 'color:rgb(0,0,255);',
    'ff0000': 'color:rgb(255,0,0);',
    '339966': 'color:rgb(51,153,102);',
    '4db2ec': 'color:rgb(77,178,236);',
    'e74c3c': 'color:#e74c3c;',
    '2980b9': 'color:#2980b9;'
  };

  docXml = docXml.replace(/<w:r(?: [^>]*)?>([\s\S]*?)<\/w:r>/g, (runTag, runInner) => {
    const colorMatch = runInner.match(/<w:color\s+[^>]*w:val="([0-9a-fA-F]{6})"/i);
    if (!colorMatch) return runTag;

    const hex = colorMatch[1].toLowerCase();
    const styleRule = colorMap[hex] || `color:#${hex};`;

    // Only wrap if it's one of the primary highlight colors (blue, red, green, light blue)
    if (hex === '222222' || hex === '111111' || hex === '000000') {
      return runTag;
    }

    // Wrap the text elements inside this run with markers
    const modifiedInner = runInner.replace(/(<w:t(?: [^>]*)?>)([\s\S]*?)(<\/w:t>)/g, (m, openT, text, closeT) => {
      if (!text.trim()) return m;
      return `${openT}%%COLOR_START_${hex}%%${text}%%COLOR_END%%${closeT}`;
    });

    return `<w:r>${modifiedInner}</w:r>`;
  });

  zip.updateFile('word/document.xml', Buffer.from(docXml, 'utf8'));
  return zip.toBuffer();
}

/**
 * Replaces the injected markers with clean HTML styled spans
 */
function restoreHtmlColors(html) {
  const colorMap = {
    '0000ff': 'rgb(0,0,255)',
    'ff0000': 'rgb(255,0,0)',
    '339966': 'rgb(51,153,102)',
    '4db2ec': 'rgb(77,178,236)',
    'e74c3c': '#e74c3c',
    '2980b9': '#2980b9'
  };

  return html.replace(/%%COLOR_START_([0-9a-fA-F]{6})%%([\s\S]*?)%%COLOR_END%%/g, (match, hex, text) => {
    const colorVal = colorMap[hex.toLowerCase()] || `#${hex}`;
    return `<span style="color:${colorVal};">${text}</span>`;
  });
}

module.exports = {
  preserveDocxColors,
  restoreHtmlColors
};
