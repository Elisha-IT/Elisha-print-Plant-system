const express = require("express");
const router = express.Router();
const mongoose = require("mongoose");
const SalesInvoice = require("../models/SalesInvoice");
const Stock = require("../models/Stock");

// Sequential Invoice No Generator: INV-YYMMDD-0001
const generateInvoiceNo = async (invoiceDate) => {
  const dateObj = invoiceDate ? new Date(invoiceDate) : new Date();
  const yy = String(dateObj.getFullYear()).slice(-2);
  const mm = String(dateObj.getMonth() + 1).padStart(2, "0");
  const dd = String(dateObj.getDate()).padStart(2, "0");
  const prefix = `INV-${yy}${mm}${dd}-`;

  const lastInvoice = await SalesInvoice.findOne({
    invoiceNo: { $regex: `^${prefix}` },
  })
    .sort({ invoiceNo: -1 })
    .lean();

  let nextSeq = 1;
  if (lastInvoice && lastInvoice.invoiceNo) {
    const parts = lastInvoice.invoiceNo.split("-");
    const lastNum = parseInt(parts[2], 10);
    if (!Number.isNaN(lastNum)) {
      nextSeq = lastNum + 1;
    }
  }

  return `${prefix}${String(nextSeq).padStart(4, "0")}`;
};

// 1. GET ALL SALES INVOICES
router.get("/", async (req, res) => {
  try {
    const invoices = await SalesInvoice.find()
      .populate("salesOrder", "orderRef buyerName")
      .populate("warehouse", "warehouseName warehouseCode")
      .populate("items.finishedGood", "itemName itemCode uom size")
      .populate("items.color", "colorName colorCode name code")
      .sort({ createdAt: -1 })
      .lean();

    res.json(invoices || []);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// 2. GET SINGLE SALES INVOICE BY ID
router.get("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid Invoice ID." });
    }

    const invoice = await SalesInvoice.findById(id)
      .populate("salesOrder", "orderRef buyerName")
      .populate("warehouse", "warehouseName warehouseCode")
      .populate("items.finishedGood", "itemName itemCode uom size")
      .populate("items.color", "colorName colorCode name code")
      .lean();

    if (!invoice) {
      return res.status(404).json({ message: "Sales Invoice not found." });
    }

    res.json(invoice);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// 3. SAVE DRAFT OR FINALIZE (COMPLETE) SALES INVOICE & DEDUCT STOCK
router.post("/save", async (req, res) => {
  const {
    invoiceId,
    invoiceDate,
    salesOrder,
    customerName,
    warehouse,
    items,
    remarks,
    status,
    createdBy,
  } = req.body;

  try {
    if (!customerName || !String(customerName).trim()) {
      return res.status(400).json({ message: "Customer name is required." });
    }
    if (!warehouse || !mongoose.Types.ObjectId.isValid(warehouse)) {
      return res
        .status(400)
        .json({ message: "Valid Finished Goods warehouse is required." });
    }

    const targetStatus = status === "Completed" ? "Completed" : "Draft";

    const validItems = Array.isArray(items)
      ? items
          .filter(
            (it) =>
              (it.finishedGood?._id || it.finishedGood) && Number(it.qty) > 0,
          )
          .map((it) => {
            const qty = Number(it.qty || 0);
            const unitPrice = Number(it.unitPrice || 0);
            return {
              finishedGood: it.finishedGood?._id || it.finishedGood,
              itemCode: it.itemCode || "",
              itemName: it.itemName || "",
              color: it.color?._id || it.color || null,
              size: it.size || "",
              uom: it.uom || "Pcs",
              qty,
              unitPrice,
              totalPrice: qty * unitPrice,
            };
          })
      : [];

    const todayStr = new Date().toISOString().split("T")[0];
    if (invoiceDate && invoiceDate < todayStr) {
      return res.status(400).json({
        message:
          "Backdated invoices are not allowed. Please select today or a future date.",
      });
    }

    if (targetStatus === 'Completed') {
  const zeroPriceLine = validItems.find((it) => Number(it.unitPrice || 0) <= 0);
     if (zeroPriceLine) {
    return res.status(400).json({
      message: `Selling price (Unit Price) is required for "${zeroPriceLine.itemName || 'item'}" before completing the invoice.`,
    });
  }
}

    if (targetStatus === "Completed" && validItems.length === 0) {
      return res.status(400).json({
        message:
          "At least one Finished Good line item is required to complete the invoice.",
      });
    }

    const grandTotal = validItems.reduce((sum, it) => sum + it.totalPrice, 0);

    let invoice = null;
    let wasAlreadyCompleted = false;

    if (invoiceId && mongoose.Types.ObjectId.isValid(invoiceId)) {
      invoice = await SalesInvoice.findById(invoiceId);
      if (invoice) {
        if (invoice.status === "Completed") {
          return res.status(400).json({
            message: "Completed Sales Invoice is locked and cannot be edited.",
          });
        }
        wasAlreadyCompleted = invoice.status === "Completed";

        invoice.invoiceDate = invoiceDate || invoice.invoiceDate;
        invoice.salesOrder = salesOrder || null;
        invoice.customerName = String(customerName).trim();
        invoice.warehouse = warehouse;
        invoice.items = validItems;
        invoice.grandTotal = grandTotal;
        invoice.remarks = remarks || "";
        invoice.status = targetStatus;
        if (targetStatus === "Completed") {
          const paid = Number(invoice.paidAmount || 0);
          const returned = Number(invoice.returnedAmount || 0);
          const bal = Math.max(0, Number((grandTotal - returned - paid).toFixed(2)));
          invoice.balanceDue = bal;
          invoice.paymentStatus =
            paid <= 0 ? "UNPAID" : bal <= 0.01 ? "PAID" : "PARTIAL";
        }
        if (createdBy) invoice.createdBy = createdBy;
      }
    }

    if (!invoice) {
      const invoiceNo = await generateInvoiceNo(invoiceDate);
      iinvoice = new SalesInvoice({
        invoiceNo,
        invoiceDate: invoiceDate || new Date().toISOString().split("T")[0],
        salesOrder: salesOrder || null,
        customerName: String(customerName).trim(),
        warehouse,
        items: validItems,
        grandTotal,
        paidAmount: 0,
        returnedAmount: 0,
        balanceDue: grandTotal,
        paymentStatus: "UNPAID",
        remarks: remarks || "",
        status: targetStatus,
        createdBy: createdBy || "",
      });
    }

    await invoice.save();

    // Deduct Finished Goods stock only once when transitioning to Completed
    if (targetStatus === "Completed" && !wasAlreadyCompleted) {
      for (const line of validItems) {
        const stockQuery = {
          warehouse: new mongoose.Types.ObjectId(warehouse),
          $or: [
            { material: new mongoose.Types.ObjectId(line.finishedGood) },
            { finishedGood: new mongoose.Types.ObjectId(line.finishedGood) },
          ],
        };

        if (line.color && mongoose.Types.ObjectId.isValid(line.color)) {
          stockQuery.color = new mongoose.Types.ObjectId(line.color);
        }

        await Stock.findOneAndUpdate(
          stockQuery,
          { $inc: { qty: -Number(line.qty || 0) } },
          { new: true },
        );
      }
    }

    const populated = await SalesInvoice.findById(invoice._id)
      .populate("salesOrder", "orderRef buyerName")
      .populate("warehouse", "warehouseName warehouseCode")
      .populate("items.finishedGood", "itemName itemCode uom size")
      .populate("items.color", "colorName colorCode name code");

    res.status(200).json(populated);
  } catch (err) {
    console.error("Sales Invoice Save Error:", err);
    res.status(500).json({ message: err.message });
  }
});

// 4. DELETE DRAFT SALES INVOICE ONLY
router.delete("/:id", async (req, res) => {
  try {
    const invoice = await SalesInvoice.findById(req.params.id);
    if (!invoice) {
      return res.status(404).json({ message: "Sales Invoice not found." });
    }

    if (invoice.status === "Completed") {
      return res.status(400).json({
        message: "Completed Sales Invoice cannot be deleted.",
      });
    }

    await SalesInvoice.findByIdAndDelete(req.params.id);
    res.json({ message: "Draft Sales Invoice deleted successfully." });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
