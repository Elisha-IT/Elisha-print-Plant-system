const express = require("express");
const router = express.Router();
const Stock = require("../models/Stock");
const Material = require("../models/Material");
const FinishedGood = require("../models/FinishedGood");
const GRN = require("../models/GRN");
const Size = require("../models/Size");
const MaterialIssue = require("../models/MaterialIssue");
const SalesInvoice = require("../models/SalesInvoice");

const isObjectId = (val) =>
  typeof val === "string" && /^[a-f\d]{24}$/i.test(val);

router.get("/", async (req, res) => {
  try {
    const liveStock = await Stock.find()
      .populate("material", "materialName materialCode category uom size")
      .populate("color", "colorName colorCode name nameS code")
      .populate("warehouse", "warehouseName warehouseCode location")
      .sort({ updatedAt: -1 })
      .lean();

    if (!liveStock || liveStock.length === 0) {
      return res.json([]);
    }

    const [recentGrns, finalizedIssues, completedInvoices] = await Promise.all([
      GRN.find({ status: "Completed" }).sort({ updatedAt: -1 }).lean(),
      MaterialIssue.find({ status: "FULLY_ISSUED" })
        .sort({ updatedAt: -1 })
        .lean(),
      SalesInvoice.find({ status: "Completed" })
        .sort({ updatedAt: -1 })
        .lean()
        .catch(() => []),
    ]);

    // 1. GRN IN Map (key: materialId__colorId__warehouseId)
    const inMap = new Map();
    const inByMatWhMap = new Map();

    for (const g of recentGrns) {
      for (const it of g.items || []) {
        const mId = String(it.material?._id || it.material || "");
        const cId = String(it.color?._id || it.color || "");
        const wId = String(it.storeLocation?._id || it.storeLocation || "");
        const qty = Number(it.receivedQty || 0);
        if (!mId || qty <= 0) continue;

        const key = `${mId}__${cId}__${wId}`;
        inMap.set(key, (inMap.get(key) || 0) + qty);

        const matWhKey = `${mId}__${wId}`;
        inByMatWhMap.set(matWhKey, (inByMatWhMap.get(matWhKey) || 0) + qty);
      }
    }

    // 2. MaterialIssue OUT Map (supports multi-item items[] + legacy flat + color:null fallback)
    const outMap = new Map();
    const outByMatWhMap = new Map();

    const addOut = (mId, cId, wId, qty) => {
      const nQty = Number(qty || 0);
      if (!mId || nQty <= 0) return;

      const exactKey = `${mId}__${cId}__${wId}`;
      outMap.set(exactKey, (outMap.get(exactKey) || 0) + nQty);

      const matWhKey = `${mId}__${wId}`;
      outByMatWhMap.set(matWhKey, (outByMatWhMap.get(matWhKey) || 0) + nQty);
    };

    for (const gi of finalizedIssues) {
      const docWh = String(gi.warehouse?._id || gi.warehouse || "");
      if (Array.isArray(gi.items) && gi.items.length > 0) {
        for (const it of gi.items) {
          const mId = String(it.material?._id || it.material || "");
          const cId = String(it.color?._id || it.color || "");
          const wId = String(it.warehouse?._id || it.warehouse || docWh || "");
          addOut(mId, cId, wId, it.issuedQty ?? it.qty ?? 0);
        }
      } else {
        const mId = String(gi.material?._id || gi.material || "");
        const cId = String(gi.color?._id || gi.color || "");
        addOut(mId, cId, docWh, gi.issuedQty ?? gi.qty ?? 0);
      }
    }

    // 3. Completed Sales Invoice OUT Map (Finished Goods)
    for (const inv of completedInvoices) {
      const wId = String(inv.warehouse?._id || inv.warehouse || "");
      for (const it of inv.items || []) {
        const fgId = String(it.finishedGood?._id || it.finishedGood || "");
        const cId = String(it.color?._id || it.color || "");
        addOut(fgId, cId, wId, it.qty || 0);
      }
    }

    // 4. Map each stock row to its best matching GRN line item if material is missing
    const stockToGrnItem = new Map();
    for (const s of liveStock) {
      const existingMatId = s.material?._id || s.material;
      if (existingMatId) continue;

      const whId = String(s.warehouse?._id || s.warehouse || "");
      const colId = String(s.color?._id || s.color || "");
      const price = Number(s.unitPrice || 0);

      let matchedLine = null;
      for (const g of recentGrns) {
        const hit = (g.items || []).find((it) => {
          const itWh = String(it.storeLocation?._id || it.storeLocation || "");
          const itCol = String(it.color?._id || it.color || "");
          const sameWh = !whId || !itWh || itWh === whId;
          const sameCol = !colId || !itCol || itCol === colId;
          const samePrice = Number(it.unitPrice || 0) === price;
          return sameWh && sameCol && samePrice && Boolean(it.material);
        });
        if (hit) {
          matchedLine = hit;
          break;
        }
      }

      if (matchedLine) {
        stockToGrnItem.set(String(s._id), matchedLine);
      }
    }

    const candidateIds = [
      ...new Set(
        [
          ...liveStock.map((s) => s.material?._id || s.material),
          ...[...stockToGrnItem.values()].map(
            (it) => it.material?._id || it.material,
          ),
        ]
          .filter(Boolean)
          .map(String),
      ),
    ];

    const [materials, finishedGoods] = await Promise.all([
      Material.find({ _id: { $in: candidateIds } }).lean(),
      FinishedGood.find({ _id: { $in: candidateIds } }).lean(),
    ]);

    const matMap = new Map(materials.map((m) => [String(m._id), m]));
    const fgMap = new Map(finishedGoods.map((fg) => [String(fg._id), fg]));

    // Count how many stock rows share the same material + warehouse so split deductions don't double-subtract
    const stockRowCountByMatWh = new Map();
    for (const s of liveStock) {
      const grnLine = stockToGrnItem.get(String(s._id)) || null;
      const rawId = String(
        s.material?._id ||
          s.material ||
          grnLine?.material?._id ||
          grnLine?.material ||
          "",
      );
      const whId = String(s.warehouse?._id || s.warehouse || "");
      if (!rawId) continue;
      const matWhKey = `${rawId}__${whId}`;
      stockRowCountByMatWh.set(
        matWhKey,
        (stockRowCountByMatWh.get(matWhKey) || 0) + 1,
      );
    }

    const enriched = liveStock.map((s) => {
      const grnLine = stockToGrnItem.get(String(s._id)) || null;
      const rawId = String(
        s.material?._id ||
          s.material ||
          grnLine?.material?._id ||
          grnLine?.material ||
          "",
      );
      const colId = String(s.color?._id || s.color || "");
      const whId = String(s.warehouse?._id || s.warehouse || "");
      const key = `${rawId}__${colId}__${whId}`;
      const matWhKey = `${rawId}__${whId}`;

      const fg = fgMap.get(rawId) || null;
      const mat =
        (s.material && typeof s.material === "object" && s.material.materialName
          ? s.material
          : null) ||
        matMap.get(rawId) ||
        null;

      const resolvedName =
        fg?.itemName ||
        fg?.name ||
        mat?.materialName ||
        mat?.itemName ||
        s.itemName ||
        "Stock Item";

      const resolvedCode =
        fg?.itemCode ||
        fg?.code ||
        mat?.materialCode ||
        mat?.itemCode ||
        s.itemCode ||
        "";

      const rawUom = fg?.uom || mat?.uom || grnLine?.uom || s.uom;
      const resolvedUom =
        rawUom && typeof rawUom === "object"
          ? rawUom.abbreviation || rawUom.uomCode || rawUom.name || "Pcs"
          : rawUom && !isObjectId(String(rawUom))
            ? rawUom
            : "Pcs";

      const exactIn = inMap.get(key) || 0;
      const exactOut = outMap.get(key) || 0;

      const fallbackIn = inByMatWhMap.get(matWhKey) || 0;
      const fallbackOut = outByMatWhMap.get(matWhKey) || 0;

      const inQty = exactIn > 0 ? exactIn : fallbackIn;
      const outQty = exactOut > 0 ? exactOut : fallbackOut;
      const liveQty = Number(s.qty ?? s.balanceQty ?? 0);

      // If exact color out exists, use in - out; if color:null fallback is used across multiple rows, trust deducted liveQty
      const computedBalance =
        exactOut > 0
          ? Math.max(0, (exactIn || liveQty) - exactOut)
          : fallbackOut > 0
            ? Math.min(liveQty, Math.max(0, fallbackIn - fallbackOut))
            : liveQty;

      const balanceQty = Number(liveQty.toFixed(6));

      return {
        ...s,
        material: mat || fg || (rawId ? rawId : null),
        finishedGood: fg,
        itemName: resolvedName,
        itemCode: resolvedCode,
        category:
          fg?.category || mat?.category || (fg ? "Finished Goods" : "General"),
        size: s.size || fg?.size || mat?.size || grnLine?.size || "",
        uom: resolvedUom,
        inQty,
        outQty,
        balanceQty,
      };
    });

    // Resolve Size ObjectIds to readable names
    const sizeIds = [
      ...new Set(
        enriched
          .map((s) => s.size)
          .filter((v) => typeof v === "string" && isObjectId(v.trim()))
          .map((v) => v.trim()),
      ),
    ];

    const sizeDocs = sizeIds.length
      ? await Size.find({ _id: { $in: sizeIds } }).lean()
      : [];
    const sizeLookup = new Map(
      sizeDocs.map((sz) => [
        String(sz._id),
        sz.sizeName || sz.sizeCode || sz.code || "",
      ]),
    );

    const finalRows = enriched.map((s) => {
      const rawSize = typeof s.size === "string" ? s.size.trim() : "";
      const cleanSize = isObjectId(rawSize)
        ? sizeLookup.get(rawSize) || ""
        : s.size || "";
      return { ...s, size: cleanSize };
    });

    const activeStockRows = finalRows.filter(
      (row) => Number(row.balanceQty ?? row.qty ?? 0) > 0,
    );
    res.json(activeStockRows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;