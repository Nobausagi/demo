function addHeaderBar(pres, slide, title, theme) {
  const { colors, fonts } = theme;

  slide.addShape(pres.shapes.RECTANGLE, {
    x: 0,
    y: 0,
    w: 10,
    h: 0.78,
    fill: { color: colors.primary },
    line: { color: colors.primary, pt: 0 },
  });

  slide.addShape(pres.shapes.RECTANGLE, {
    x: 0,
    y: 0,
    w: 0.12,
    h: 0.78,
    fill: { color: colors.accent },
    line: { color: colors.accent, pt: 0 },
  });

  slide.addText(title || "", {
    x: 0.38,
    y: 0.12,
    w: 8.6,
    h: 0.45,
    fontFace: fonts.header,
    fontSize: 24,
    bold: true,
    color: colors.textLight,
    align: "left",
    valign: "middle",
    margin: 0,
  });
}

function contentStartY() {
  return 1.05;
}

function addPageNumber(slide, page, theme) {
  const { colors, fonts } = theme;
  slide.addText(String(page), {
    x: 9.1,
    y: 5.15,
    w: 0.5,
    h: 0.2,
    fontFace: fonts.body,
    fontSize: 9,
    color: colors.textMuted,
    align: "right",
    valign: "middle",
    margin: 0,
  });
}

function addFooterNote(slide, note, theme) {
  if (!note) return;
  const { colors, fonts } = theme;
  slide.addText(note, {
    x: 0.4,
    y: 5.12,
    w: 8.2,
    h: 0.22,
    fontFace: fonts.body,
    fontSize: 9,
    color: colors.textMuted,
    align: "left",
    valign: "middle",
    margin: 0,
  });
}

function buildBulletItems(items = []) {
  return items.map((item, index) => {
    if (typeof item === "string") {
      return {
        text: item,
        options: {
          bullet: { indent: 18 },
          breakLine: index !== items.length - 1,
        },
      };
    }

    const level = Math.max(0, Number(item.level || 0));
    return {
      text: item.text || "",
      options: {
        bullet: { indent: 18 + level * 14 },
        breakLine: index !== items.length - 1,
      },
    };
  });
}

function addImageOrPlaceholder(pres, slide, image, x, y, w, h, theme) {
  const { colors, fonts } = theme;
  const imageOptions = image || {};
  const hasImage = Boolean(imageOptions.path || imageOptions.data);

  if (hasImage) {
    slide.addImage({
      path: imageOptions.path,
      data: imageOptions.data,
      x,
      y,
      w,
      h,
    });
    return;
  }

  slide.addShape(pres.shapes.RECTANGLE, {
    x,
    y,
    w,
    h,
    fill: { color: colors.bgLight },
    line: { color: colors.secondary, pt: 1 },
  });

  slide.addText(imageOptions.label || "Image Placeholder", {
    x: x + 0.2,
    y: y + h / 2 - 0.2,
    w: w - 0.4,
    h: 0.4,
    fontFace: fonts.body,
    fontSize: 14,
    color: colors.textMuted,
    align: "center",
    valign: "middle",
    margin: 0,
  });
}

module.exports = {
  addFooterNote,
  addHeaderBar,
  addImageOrPlaceholder,
  addPageNumber,
  buildBulletItems,
  contentStartY,
};
