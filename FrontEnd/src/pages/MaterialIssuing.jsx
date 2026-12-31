import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  Plus,
  Search,
  CheckCircle,
  AlertCircle,
  Loader2,
  X,
  FileText,
  Printer,
  Trash2,
  Lock,
  Check,
  Save,
  RotateCcw,
} from "lucide-react";
import API from "../api/axiosInstance";
import PrintDocHeader from "../components/PrintDocHeader";

const emptyInvoiceRow = () => ({
  finishedGood: "",
  itemCode: "",
  itemName: "",
  color: "",
  size: "",
  uom: "Pcs",
  qty: 1,
  unitPrice: 0,
  minUnitPrice: 0,
  totalPrice: 0,
  maxQty: null,
});

const MaterialIssuing = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("material"); // 'material' | 'invoice'
  const currentUsername = localStorage.getItem("username") || "ADMIN";
  const todayStr = new Date().toISOString().split("T")[0];

  // =========================================================================
  // TAB 1: RAW MATERIAL ISSUING (GI) & SUPPLIER RETURN STATES
  // =========================================================================
  const [issuesList, setIssuesList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  const [productionOrders, setProductionOrders] = useState([]);
  const [completedGrns, setCompletedGrns] = useState([]);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [issueMode, setIssueMode] = useState("PRODUCTION"); // 'PRODUCTION' | 'SUPPLIER_RETURN'
  const [manualIssueForm, setManualIssueForm] = useState({
    salesOrderId: "",
    productionOrderId: "",
    issueDate: todayStr,
    items: [],
  });
  const [poBOMItems, setPoBOMItems] = useState([]);
  const [poSearchTerm, setPoSearchTerm] = useState("");
  const [isPoDropdownOpen, setIsPoDropdownOpen] = useState(false);
  const poDropdownRef = useRef(null);

  // Supplier Return States
  const [selectedReturnGrnId, setSelectedReturnGrnId] = useState("");
  const [returnReason, setReturnReason] = useState("");
  const [returnItems, setReturnItems] = useState([]);
  const [returnSubmitting, setReturnSubmitting] = useState(false);

  // =========================================================================
  // TAB 2: SALES INVOICE / FG DISPATCH (INV) STATES
  // =========================================================================
  const [invoices, setInvoices] = useState([]);
  const [salesOrders, setSalesOrders] = useState([]);
  const [finishedGoods, setFinishedGoods] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [colors, setColors] = useState([]);
  const [uomList, setUomList] = useState([]);
  const [stocks, setStocks] = useState([]);

  const [invSearchTerm, setInvSearchTerm] = useState("");
  const [invStatusFilter, setInvStatusFilter] = useState("All");

  const [invSoSearchTerm, setInvSoSearchTerm] = useState("");
  const [isInvSoDropdownOpen, setIsInvSoDropdownOpen] = useState(false);
  const invSoDropdownRef = useRef(null);

  const [isInvModalOpen, setIsInvModalOpen] = useState(false);
  const [editingInvoiceId, setEditingInvoiceId] = useState(null);
  const [editingInvoiceStatus, setEditingInvoiceStatus] = useState("Draft");
  const [editingInvoiceNo, setEditingInvoiceNo] = useState("");
  const [invSaving, setInvSaving] = useState(false);
  const [printInvoice, setPrintInvoice] = useState(null);

  const [invForm, setInvForm] = useState({
    invoiceDate: todayStr,
    salesOrder: "",
    customerName: "",
    warehouse: "",
    remarks: "",
  });
  const [invItems, setInvItems] = useState([emptyInvoiceRow()]);

  // =========================================================================
  // HELPERS
  // =========================================================================
  const isObjectId = (val) =>
    typeof val === "string" && /^[a-f\d]{24}$/i.test(val);

  const resolveUomLabel = (uomVal, uoms = uomList) => {
    if (!uomVal) return "Pcs";
    if (typeof uomVal === "object") {
      return uomVal.abbreviation || uomVal.uomCode || uomVal.name || "Pcs";
    }
    if (isObjectId(String(uomVal))) {
      const matched = uoms.find((u) => String(u._id) === String(uomVal));
      return (
        matched?.abbreviation || matched?.uomCode || matched?.name || "Pcs"
      );
    }
    return String(uomVal);
  };

  const getColorLabel = (colorVal) => {
    const colorId = colorVal?._id || colorVal;
    const matched = colors.find((c) => String(c._id) === String(colorId));
    return matched?.colorName || matched?.name || "Default";
  };

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (poDropdownRef.current && !poDropdownRef.current.contains(e.target)) {
        setIsPoDropdownOpen(false);
      }
      if (
        invSoDropdownRef.current &&
        !invSoDropdownRef.current.contains(e.target)
      ) {
        setIsInvSoDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Already COMPLETED invoiced qty for a Sales Order (optionally per Finished Good / itemCode)
  const getInvoicedQtyForSo = (soId, fgId = null, itemCode = "") => {
    const codeNorm = String(itemCode || "").trim().toLowerCase();

    return invoices
      .filter(
        (inv) =>
          inv.status === "Completed" &&
          String(inv.salesOrder?._id || inv.salesOrder || "") === String(soId),
      )
      .reduce((total, inv) => {
        const lineSum = (inv.items || [])
          .filter((it) => {
            if (!fgId && !codeNorm) return true;
            const itemFgId = String(
              it.finishedGood?._id || it.finishedGood || "",
            );
            const itemCodeMatch =
              codeNorm &&
              String(it.itemCode || it.finishedGood?.itemCode || "")
                .trim()
                .toLowerCase() === codeNorm;
            return (fgId && itemFgId === String(fgId)) || itemCodeMatch;
          })
          .reduce((s, it) => s + Number(it.qty || 0), 0);
        return total + lineSum;
      }, 0);
  };

  // Live stock balance for a Finished Good / Material (with itemCode fallback + warehouse/color filter)
  const getLiveStockQty = (
    itemId,
    colorId = null,
    warehouseId = null,
    itemCode = "",
  ) => {
    const codeNorm = String(itemCode || "").trim().toLowerCase();
    if (!itemId && !codeNorm) return 0;

    return stocks
      .filter((s) => {
        const sFgId = String(s.finishedGood?._id || s.finishedGood || "");
        const sMatId = String(s.material?._id || s.material || "");
        const sCode = String(
          s.itemCode || s.finishedGood?.itemCode || s.material?.itemCode || "",
        )
          .trim()
          .toLowerCase();

        const matchesItem =
          (itemId &&
            (sFgId === String(itemId) || sMatId === String(itemId))) ||
          (codeNorm && sCode && sCode === codeNorm);

        if (!matchesItem) return false;

        if (colorId) {
          const sColId = String(s.color?._id || s.color || "");
          if (sColId && sColId !== String(colorId)) return false;
        }
        if (warehouseId) {
          const sWhId = String(s.warehouse?._id || s.warehouse || "");
          if (sWhId && sWhId !== String(warehouseId)) return false;
        }
        return true;
      })
      .reduce((sum, s) => sum + Number(s.balanceQty ?? s.qty ?? 0), 0);
  };

  // Already returned qty from a specific GRN for a material/color (supports legacy & multi-item)
  const getAlreadyReturnedQtyForGrn = (grnId, matId, colorId = "") => {
    return issuesList
      .filter(
        (iss) =>
          iss.issueCategory === "SUPPLIER_RETURN" &&
          String(iss.grnReference?._id || iss.grnReference || "") ===
            String(grnId),
      )
      .reduce((sum, iss) => {
        if (Array.isArray(iss.items) && iss.items.length > 0) {
          const lineSum = iss.items
            .filter(
              (it) =>
                String(it.material?._id || it.material || "") ===
                  String(matId) &&
                (!colorId ||
                  String(it.color?._id || it.color || "") === String(colorId)),
            )
            .reduce((s, it) => s + Number(it.issuedQty || it.qty || 0), 0);
          return sum + lineSum;
        }

        const matchesLegacy =
          String(iss.material?._id || iss.material || "") === String(matId) &&
          (!colorId ||
            String(iss.color?._id || iss.color || "") === String(colorId));
        return sum + (matchesLegacy ? Number(iss.issuedQty || 0) : 0);
      }, 0);
  };

  // Already issued qty for a Production Order / Sales Order (supports legacy & multi-item)
  const getAlreadyIssuedQtyForProduction = (poId, soId, matId, colorId = "") => {
    return issuesList
      .filter((iss) => {
        if (iss.issueCategory === "SUPPLIER_RETURN") return false;
        const issPoId = String(
          iss.productionOrder?._id || iss.productionOrder || "",
        );
        const issSoId = String(iss.salesOrder?._id || iss.salesOrder || "");
        if (poId && issPoId) return issPoId === String(poId);
        if (soId && issSoId) return issSoId === String(soId);
        return false;
      })
      .reduce((sum, iss) => {
        if (Array.isArray(iss.items) && iss.items.length > 0) {
          const lineSum = iss.items
            .filter(
              (it) =>
                String(it.material?._id || it.material || "") ===
                  String(matId) &&
                (!colorId ||
                  String(it.color?._id || it.color || "") === String(colorId)),
            )
            .reduce((s, it) => s + Number(it.issuedQty || it.qty || 0), 0);
          return sum + lineSum;
        }

        const matchesLegacy =
          String(iss.material?._id || iss.material || "") === String(matId) &&
          (!colorId ||
            String(iss.color?._id || iss.color || "") === String(colorId));
        return sum + (matchesLegacy ? Number(iss.issuedQty || 0) : 0);
      }, 0);
  };

  // Compute returnable lines for a GRN: min(GRN remaining, live warehouse stock)
  const buildReturnableItemsForGrn = (grn) => {
    if (!grn || !Array.isArray(grn.items)) return [];

    return grn.items
      .map((it) => {
        const matId = String(it.material?._id || it.material || "");
        if (!matId) return null;

        const colId = String(it.color?._id || it.color || "");
        const whId = String(it.storeLocation?._id || it.storeLocation || "");
        const receivedQty = Number(it.receivedQty || 0);
        const alreadyReturned = getAlreadyReturnedQtyForGrn(
          grn._id,
          matId,
          colId,
        );
        const grnRemaining = Math.max(0, receivedQty - alreadyReturned);
        const liveStock = getLiveStockQty(matId, colId || null, whId || null);

        const maxReturnQty = Math.max(0, Math.min(grnRemaining, liveStock));
        if (maxReturnQty <= 0) return null;

        return {
          material: matId,
          materialName:
            it.material?.materialName ||
            it.material?.itemName ||
            it.materialName ||
            "Material",
          materialCode:
            it.material?.materialCode || it.material?.itemCode || "",
          color: colId || null,
          colorName:
            it.color?.colorName || it.color?.name || getColorLabel(colId),
          storeLocation: whId || null,
          size: it.size || "",
          uom: resolveUomLabel(it.uom || it.material?.uom),
          receivedQty,
          alreadyReturned,
          liveStock,
          maxReturnQty,
          returnQty: 0,
        };
      })
      .filter(Boolean);
  };

  // Hide GRNs that have zero returnable stock left
  const availableReturnGrns = completedGrns.filter(
    (g) => buildReturnableItemsForGrn(g).length > 0,
  );

  // Filter Production Orders that still have unissued BOM quantity
  const availableProductionOrders = productionOrders.filter((po) => {
    const isEligibleStatus =
      po.status === "Completed" || (po.bomItems && po.bomItems.length > 0);
    if (!isEligibleStatus) return false;

    const bom = Array.isArray(po.bomItems) ? po.bomItems : [];
    if (bom.length === 0) return false;

    const soId = po.salesOrder?._id || po.salesOrder || "";
    return bom.some((item) => {
      const matId = String(item.material?._id || item.material || "");
      if (!matId) return false;
      const colId = String(item.color?._id || item.color || "");
      const reqQty = Number(item.requiredQty ?? item.qty ?? 0);
      const alreadyIssued = getAlreadyIssuedQtyForProduction(
        po._id,
        soId,
        matId,
        colId,
      );
      return Math.max(0, reqQty - alreadyIssued) > 0;
    });
  });

  const filteredProductionOrders = availableProductionOrders.filter((po) => {
    const q = poSearchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      (po.productionOrderNo || "").toLowerCase().includes(q) ||
      (po.salesOrder?.orderRef || "").toLowerCase().includes(q) ||
      (po.salesOrder?.buyerName || "").toLowerCase().includes(q)
    );
  });

  // System base unit price (from Finished Good master or Stock ledger)
  const getSystemUnitPrice = (fgObj) => {
    if (!fgObj) return 0;
    const masterPrice = Number(fgObj.unitCost || fgObj.unitPrice || 0);
    if (masterPrice > 0) return masterPrice;

    const matchedStock = stocks.find((s) => {
      const sFgId = String(
        s.finishedGood?._id ||
          s.finishedGood ||
          s.material?._id ||
          s.material ||
          "",
      );
      return sFgId === String(fgObj._id) && Number(s.unitPrice || 0) > 0;
    });
    return Number(matchedStock?.unitPrice || 0);
  };

  // Show Sales Orders that still have un-invoiced balance (even if status is Completed)
  const availableSalesOrders = salesOrders.filter((so) => {
    const st = String(so.status || "").toLowerCase();
    if (["cancelled", "delivered", "closed"].includes(st)) {
      return false;
    }

    const soItems = so.items || [];
    const totalSoQty = soItems.reduce(
      (sum, it) => sum + Number(it.quantity ?? it.qty ?? 0),
      0,
    );
    if (totalSoQty <= 0) return false;

    const totalInvoiced = getInvoicedQtyForSo(so._id);
    return totalInvoiced < totalSoQty;
  });

  const filteredInvoiceSalesOrders = availableSalesOrders.filter((so) => {
    const q = invSoSearchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      (so.orderRef || "").toLowerCase().includes(q) ||
      (so.buyerName || "").toLowerCase().includes(q)
    );
  });

  const selectedInvoiceSo = salesOrders.find(
    (s) => String(s._id) === String(invForm.salesOrder),
  );

  const getInvoiceSoSummary = (so) => {
    if (!so) return null;
    const orderQty = (so.items || []).reduce(
      (sum, it) => sum + Number(it.quantity ?? it.qty ?? 0),
      0,
    );
    const invoicedQty = getInvoicedQtyForSo(so._id);
    const remainingQty = Math.max(0, orderQty - invoicedQty);

    const liveStockQty = (so.items || []).reduce((sum, si) => {
      const fgId = String(
        si.finishedGood?._id || si.finishedGood || si.material?._id || "",
      );
      const colId = String(si.color?._id || si.color || "");
      return (
        sum +
        getLiveStockQty(
          fgId,
          colId || null,
          invForm.warehouse || null,
          si.itemCode || "",
        )
      );
    }, 0);

    return { orderQty, invoicedQty, remainingQty, liveStockQty };
  };

  // Only allow items from the selected SO with remaining balance > 0
  const getAllowedItemsForInvoice = (soIdOverride = invForm.salesOrder) => {
    if (!soIdOverride) {
      return finishedGoods.map((fg) => ({
        ...fg,
        maxQty: null,
        stockQty: getLiveStockQty(
          fg._id,
          null,
          invForm.warehouse || null,
          fg.itemCode || fg.code || "",
        ),
        presetColorId: fg.color?._id || fg.color || "",
        minUnitPrice: getSystemUnitPrice(fg),
      }));
    }

    const so = salesOrders.find((s) => String(s._id) === String(soIdOverride));
    if (!so || !Array.isArray(so.items)) return [];

    return so.items
      .map((si, idx) => {
        const fgId = String(
          si.finishedGood?._id || si.finishedGood || si.material?._id || "",
        );
        const codeNorm = String(si.itemCode || "").trim().toLowerCase();

        const fgObj =
          finishedGoods.find(
            (f) =>
              String(f._id) === fgId ||
              (codeNorm &&
                String(f.itemCode || f.code || "").trim().toLowerCase() ===
                  codeNorm),
          ) || {
            _id: fgId || `so-line-${idx}`,
            itemCode: si.itemCode || "",
            itemName: si.itemName || "Finished Good",
            uom: si.uom || "Pcs",
            size: si.size || "",
            unitPrice: Number(si.unitPrice || 0),
          };

        const soQty = Number(si.quantity ?? si.qty ?? 0);
        const alreadyInvoiced = getInvoicedQtyForSo(
          so._id,
          fgObj._id,
          si.itemCode || fgObj.itemCode || "",
        );
        const remainingQty = Math.max(0, soQty - alreadyInvoiced);
        if (remainingQty <= 0) return null;

        const colId =
          si.color?._id || si.color || fgObj.color?._id || fgObj.color || "";
        const stockQty = getLiveStockQty(
          fgObj._id,
          colId || null,
          invForm.warehouse || null,
          si.itemCode || fgObj.itemCode || "",
        );

        return {
          ...fgObj,
          maxQty: remainingQty,
          stockQty,
          presetColorId: colId,
          minUnitPrice: getSystemUnitPrice(fgObj),
        };
      })
      .filter(Boolean);
  };

  // =========================================================================
  // DATA FETCHING
  // =========================================================================
  const fetchAllData = async () => {
    try {
      setLoading(true);
      const [
        issueRes,
        poRes,
        invRes,
        soRes,
        fgRes,
        whRes,
        colRes,
        uomRes,
        stockRes,
        grnRes,
      ] = await Promise.all([
        API.get("/material-issues").catch(() => ({ data: [] })),
        API.get("/production-orders").catch(() => ({ data: [] })),
        API.get("/sales-invoices").catch(() => ({ data: [] })),
        API.get("/sales-orders").catch(() => ({ data: [] })),
        API.get("/finished-goods").catch(() => ({ data: [] })),
        API.get("/warehouses").catch(() => ({ data: [] })),
        API.get("/colors").catch(() => ({ data: [] })),
        API.get("/uoms").catch(() => ({ data: [] })),
        API.get("/stocks").catch(() => ({ data: [] })),
        API.get("/grn").catch(() => ({ data: [] })),
      ]);

      const rawGrns = Array.isArray(grnRes.data)
        ? grnRes.data
        : grnRes.data?.data || [];

      setUomList(
        Array.isArray(uomRes.data) ? uomRes.data : uomRes.data?.data || [],
      );
      setIssuesList(Array.isArray(issueRes.data) ? issueRes.data : []);
      setProductionOrders(Array.isArray(poRes.data) ? poRes.data : []);
      setInvoices(Array.isArray(invRes.data) ? invRes.data : []);
      setSalesOrders(Array.isArray(soRes.data) ? soRes.data : []);
      setFinishedGoods(Array.isArray(fgRes.data) ? fgRes.data : []);
      setWarehouses(Array.isArray(whRes.data) ? whRes.data : []);
      setColors(Array.isArray(colRes.data) ? colRes.data : []);
      setStocks(
        Array.isArray(stockRes.data)
          ? stockRes.data
          : stockRes.data?.data || [],
      );
      setCompletedGrns(rawGrns.filter((g) => g.status === "Completed"));
    } catch (err) {
      console.error("Failed to fetch issuing/invoice data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData();
  }, []);

  // =========================================================================
  // TAB 1 HANDLERS (RAW MATERIAL ISSUING & SUPPLIER RETURN)
  // =========================================================================
  const handleCloseManualModal = () => {
    setIsManualModalOpen(false);
    setIssueMode("PRODUCTION");
    setManualIssueForm({
      salesOrderId: "",
      productionOrderId: "",
      issueDate: todayStr,
      items: [],
    });
    setPoBOMItems([]);
    setPoSearchTerm("");
    setIsPoDropdownOpen(false);
    setSelectedReturnGrnId("");
    setReturnReason("");
    setReturnItems([]);
  };

  const handleProductionOrderChange = async (poId) => {
    const selectedPO = productionOrders.find((po) => po._id === poId);
    const soId = selectedPO?.salesOrder?._id || selectedPO?.salesOrder || "";

    setManualIssueForm((prev) => ({
      ...prev,
      productionOrderId: poId,
      salesOrderId: soId,
    }));
    if (!poId) {
      setPoBOMItems([]);
      return;
    }

    try {
      const res = await API.get(
        `/material-issues/production-order-bom/${poId}`,
      );
      const rawBom = Array.isArray(res.data) ? res.data : [];
      const mappedBom = rawBom
        .map((item) => {
          const matId = String(item.material?._id || item.material || "");
          const colId = String(item.color?._id || item.color || "");
          const baseReqQty = Number(item.requiredQty ?? item.qty ?? 0);
          const alreadyIssued = getAlreadyIssuedQtyForProduction(
            poId,
            soId,
            matId,
            colId,
          );
          const remainingQty = Math.max(0, baseReqQty - alreadyIssued);
          if (remainingQty <= 0) return null;

          return {
            ...item,
            baseRequiredQty: baseReqQty,
            alreadyIssued,
            maxIssueQty: remainingQty,
            requiredQty: remainingQty,
            qty: remainingQty,
          };
        })
        .filter(Boolean);

      setPoBOMItems(mappedBom);
    } catch (err) {
      console.error("BOM load failed", err);
    }
  };

  const handleBomQtyChange = (index, rawVal) => {
    const num = Math.max(0, Number(rawVal || 0));
    setPoBOMItems((prev) =>
      prev.map((row, idx) => {
        if (idx !== index) return row;
        const maxQty =
          row.maxIssueQty !== undefined ? Number(row.maxIssueQty) : num;
        const clamped = Math.min(num, maxQty);
        return { ...row, requiredQty: clamped, qty: clamped };
      }),
    );
  };

  const handleSaveManualIssue = async (finalizeNow = false) => {
    const validBomItems = poBOMItems.filter(
      (it) => Number(it.requiredQty ?? it.qty ?? 0) > 0,
    );
    if (validBomItems.length === 0) {
      alert("Enter an issue quantity greater than 0 for at least one item.");
      return;
    }

    const overBom = validBomItems.find(
      (it) =>
        it.maxIssueQty !== undefined &&
        Number(it.requiredQty ?? it.qty ?? 0) > Number(it.maxIssueQty),
    );
    if (overBom) {
      alert(
        `Cannot issue more than remaining balance (${overBom.maxIssueQty}) for ${overBom.materialName || overBom.material?.materialName || "item"}.`,
      );
      return;
    }

    try {
      setReturnSubmitting(true);
      const payload = {
        salesOrderId: manualIssueForm.salesOrderId,
        productionOrderId: manualIssueForm.productionOrderId,
        items: validBomItems,
        finalizeNow,
      };
      await API.post("/material-issues/manual-issue", payload);
      alert(
        finalizeNow
          ? "Material Issue finalized and stock updated!"
          : "Material Issue saved as Draft!",
      );
      handleCloseManualModal();
      fetchAllData();
    } catch (err) {
      alert(
        err.response?.data?.message ||
          "Save failed. Please check backend connection.",
      );
    } finally {
      setReturnSubmitting(false);
    }
  };

  const handleReturnGrnChange = (grnId) => {
    setSelectedReturnGrnId(grnId);
    if (!grnId) {
      setReturnItems([]);
      return;
    }
    const matchedGrn = availableReturnGrns.find(
      (g) => String(g._id) === String(grnId),
    );
    setReturnItems(matchedGrn ? buildReturnableItemsForGrn(matchedGrn) : []);
  };

  const handleReturnQtyChange = (index, rawVal) => {
    setReturnItems((prev) =>
      prev.map((row, idx) => {
        if (idx !== index) return row;
        const num = Number(rawVal || 0);
        const clamped = Math.max(0, Math.min(num, row.maxReturnQty));
        return { ...row, returnQty: clamped };
      }),
    );
  };

  const handleSaveSupplierReturn = async (finalizeNow = true) => {
    const selectedGrn = availableReturnGrns.find(
      (g) => String(g._id) === String(selectedReturnGrnId),
    );
    if (!selectedGrn) {
      alert("Please select a valid GRN with available stock.");
      return;
    }

    const linesToReturn = returnItems.filter(
      (it) => Number(it.returnQty || 0) > 0,
    );
    if (linesToReturn.length === 0) {
      alert("Enter a return quantity greater than 0 for at least one item.");
      return;
    }

    const overLine = linesToReturn.find(
      (it) => Number(it.returnQty) > Number(it.maxReturnQty),
    );
    if (overLine) {
      alert(
        `Cannot return more than available quantity (${overLine.maxReturnQty}) for ${overLine.materialName}.`,
      );
      return;
    }

    try {
      setReturnSubmitting(true);
      await API.post("/material-issues/supplier-return", {
        grnId: selectedGrn._id,
        supplierId: selectedGrn.supplier?._id || selectedGrn.supplier || null,
        warehouseId: linesToReturn[0]?.storeLocation || null,
        reason: returnReason.trim() || "Damaged / Rejected Return to Supplier",
        items: linesToReturn,
        finalizeNow,
      });

      alert(
        finalizeNow
          ? "Supplier Return finalized and stock deducted!"
          : "Supplier Return Draft created successfully!",
      );
      handleCloseManualModal();
      fetchAllData();
    } catch (err) {
      alert(err.response?.data?.message || "Failed to create supplier return.");
    } finally {
      setReturnSubmitting(false);
    }
  };

  // =========================================================================
  // TAB 2 HANDLERS (SALES INVOICE / FG DISPATCH)
  // =========================================================================
  const openNewInvoiceModal = () => {
    setEditingInvoiceId(null);
    setEditingInvoiceStatus("Draft");
    setEditingInvoiceNo("");
    setInvSoSearchTerm("");
    setIsInvSoDropdownOpen(false);
    setInvForm({
      invoiceDate: todayStr,
      salesOrder: "",
      customerName: "",
      warehouse: "",
      remarks: "",
    });
    setInvItems([emptyInvoiceRow()]);
    setIsInvModalOpen(true);
  };

  const openExistingInvoice = (inv) => {
    if (inv.status === "Completed") {
      setPrintInvoice(inv);
      return;
    }
    const soId = inv.salesOrder?._id || inv.salesOrder || "";
    const allowedItems = getAllowedItemsForInvoice(soId);
    const soRef = inv.salesOrder?.orderRef || "";

    setEditingInvoiceId(inv._id);
    setEditingInvoiceStatus(inv.status || "Draft");
    setEditingInvoiceNo(inv.invoiceNo || "");
    setInvSoSearchTerm(
      soRef ? `${soRef} - ${inv.customerName || ""}` : "",
    );
    setIsInvSoDropdownOpen(false);
    setInvForm({
      invoiceDate:
        inv.invoiceDate && inv.invoiceDate >= todayStr
          ? inv.invoiceDate
          : todayStr,
      salesOrder: soId,
      customerName: inv.customerName || "",
      warehouse: inv.warehouse?._id || inv.warehouse || "",
      remarks: inv.remarks || "",
    });
    setInvItems(
      inv.items && inv.items.length > 0
        ? inv.items.map((it) => {
            const fgId = it.finishedGood?._id || it.finishedGood || "";
            const matchedAllowed = allowedItems.find(
              (a) => String(a._id) === String(fgId),
            );
            const matchedFg = finishedGoods.find(
              (f) => String(f._id) === String(fgId),
            );
            const minUnitPrice =
              matchedAllowed?.minUnitPrice ?? getSystemUnitPrice(matchedFg);

            return {
              finishedGood: fgId,
              itemCode: it.itemCode || it.finishedGood?.itemCode || "",
              itemName: it.itemName || it.finishedGood?.itemName || "",
              color: it.color?._id || it.color || "",
              size: it.size || "",
              uom: resolveUomLabel(it.uom || it.finishedGood?.uom),
              qty: Number(it.qty || 0),
              unitPrice: Number(it.unitPrice || 0),
              minUnitPrice: Number(minUnitPrice || 0),
              totalPrice: Number(it.totalPrice || 0),
              maxQty: matchedAllowed?.maxQty ?? null,
            };
          })
        : [emptyInvoiceRow()],
    );
    setIsInvModalOpen(true);
  };

  const handleInvoiceSoChange = (soId) => {
    const matchedSo = salesOrders.find((s) => String(s._id) === String(soId));
    setInvForm((prev) => ({
      ...prev,
      salesOrder: soId,
      customerName: matchedSo?.buyerName || prev.customerName,
    }));
    setInvItems([emptyInvoiceRow()]);
  };

  const handleInvItemChange = (index, field, value) => {
    const allowedItems = getAllowedItemsForInvoice();

    setInvItems((prev) =>
      prev.map((row, idx) => {
        if (idx !== index) return row;
        const updated = { ...row, [field]: value };

        if (field === "finishedGood") {
          const fg = allowedItems.find((f) => String(f._id) === String(value));
          if (fg) {
            const sysPrice = Number(fg.minUnitPrice || getSystemUnitPrice(fg));
            updated.itemCode = fg.itemCode || fg.code || "";
            updated.itemName = fg.itemName || fg.name || "";
            updated.size = fg.size || "";
            updated.color = fg.presetColorId || "";
            updated.uom = resolveUomLabel(fg.uom);
            updated.unitPrice = sysPrice;
            updated.minUnitPrice = sysPrice;
            updated.maxQty = fg.maxQty;
            updated.qty =
              fg.maxQty !== null && fg.maxQty > 0 ? Math.min(1, fg.maxQty) : 1;
          } else {
            return emptyInvoiceRow();
          }
        }

        if (
          field === "qty" &&
          updated.maxQty !== null &&
          updated.maxQty !== undefined
        ) {
          const numVal = Number(value || 0);
          if (numVal > updated.maxQty) {
            updated.qty = updated.maxQty;
          }
        }

        const q = Number(updated.qty || 0);
        const p = Number(updated.unitPrice || 0);
        updated.totalPrice = q * p;
        return updated;
      }),
    );
  };

  const handleAddInvRow = () => {
    setInvItems((prev) => [...prev, emptyInvoiceRow()]);
  };

  const handleRemoveInvRow = (index) => {
    if (invItems.length > 1) {
      setInvItems((prev) => prev.filter((_, i) => i !== index));
    }
  };

  const invGrandTotal = invItems.reduce(
    (sum, it) => sum + Number(it.totalPrice || 0),
    0,
  );

  const handleSaveInvoice = async (targetStatus) => {
    if (invForm.invoiceDate < todayStr) {
      alert(
        "Backdated invoices are not allowed. Please select today or a future date.",
      );
      return;
    }
    if (!invForm.customerName.trim()) {
      alert("Please enter a Customer Name.");
      return;
    }
    if (!invForm.warehouse) {
      alert("Please select a Finished Goods Warehouse.");
      return;
    }

    const validItems = invItems.filter(
      (it) => it.finishedGood && Number(it.qty) > 0,
    );
    if (targetStatus === "Completed" && validItems.length === 0) {
      alert("Add at least one Finished Good line item before completing.");
      return;
    }

    if (targetStatus === "Completed") {
      const zeroPrice = validItems.find((it) => Number(it.unitPrice || 0) <= 0);
      if (zeroPrice) {
        alert(
          `Please enter a valid Selling Price (Unit Price > 0) for ${zeroPrice.itemName || "the item"}.`,
        );
        return;
      }

      const belowMinPrice = validItems.find(
        (it) =>
          Number(it.minUnitPrice || 0) > 0 &&
          Number(it.unitPrice || 0) < Number(it.minUnitPrice || 0),
      );
      if (belowMinPrice) {
        alert(
          `Unit Price for "${belowMinPrice.itemName}" cannot be lower than the system unit price (LKR ${Number(
            belowMinPrice.minUnitPrice,
          ).toFixed(2)}).`,
        );
        return;
      }

      const overQty = validItems.find(
        (it) =>
          it.maxQty !== null &&
          it.maxQty !== undefined &&
          Number(it.qty) > it.maxQty,
      );
      if (overQty) {
        alert(
          `Cannot issue more than remaining SO balance (${overQty.maxQty}) for ${overQty.itemName}.`,
        );
        return;
      }
    }

    try {
      setInvSaving(true);
      const payload = {
        invoiceId: editingInvoiceId,
        invoiceDate: invForm.invoiceDate,
        salesOrder: invForm.salesOrder || null,
        customerName: invForm.customerName.trim(),
        warehouse: invForm.warehouse,
        items: validItems,
        remarks: invForm.remarks,
        status: targetStatus,
        createdBy: currentUsername,
      };

      const res = await API.post("/sales-invoices/save", payload);
      alert(
        targetStatus === "Completed"
          ? `Invoice ${res.data?.invoiceNo || ""} finalized and FG stock updated!`
          : `Invoice draft ${res.data?.invoiceNo || ""} saved!`,
      );
      setIsInvModalOpen(false);
      await fetchAllData();
    } catch (err) {
      console.error("Invoice save error:", err);
      alert(err.response?.data?.message || "Failed to save sales invoice.");
    } finally {
      setInvSaving(false);
    }
  };

  const handleDeleteDraftInvoice = async (invId, invNo = "") => {
    if (
      !window.confirm(
        `Delete draft invoice ${invNo ? `(${invNo})` : ""}? This cannot be undone.`,
      )
    ) {
      return;
    }

    try {
      await API.delete(`/sales-invoices/${invId}`);
      alert("Draft invoice deleted.");
      setIsInvModalOpen(false);
      await fetchAllData();
    } catch (err) {
      alert(err.response?.data?.message || "Failed to delete draft invoice.");
    }
  };

  // =========================================================================
  // FILTERED LISTS
  // =========================================================================
  const pendingIssueCount = issuesList.filter(
    (issue) => issue.status === "PENDING_ISSUE",
  ).length;
  const completedIssueCount = issuesList.length - pendingIssueCount;

  const filteredIssues = issuesList.filter((issue) => {
    const term = searchTerm.toLowerCase();
    const matchesItems =
      Array.isArray(issue.items) &&
      issue.items.some((it) =>
        (it.material?.materialName || "").toLowerCase().includes(term),
      );

    const matchesSearch =
      !term ||
      (issue.issueNo && issue.issueNo.toLowerCase().includes(term)) ||
      (issue._id && issue._id.toLowerCase().includes(term)) ||
      (issue.salesOrder?.orderRef &&
        issue.salesOrder.orderRef.toLowerCase().includes(term)) ||
      (issue.grnReference?.grnNo &&
        issue.grnReference.grnNo.toLowerCase().includes(term)) ||
      (issue.supplier?.supplierName &&
        issue.supplier.supplierName.toLowerCase().includes(term)) ||
      (issue.material?.materialName &&
        issue.material.materialName.toLowerCase().includes(term)) ||
      matchesItems;

    const formattedStatus =
      issue.status === "PENDING_ISSUE" ? "Draft / Pending" : "Fully Issued";
    const matchesStatus =
      statusFilter === "All" || formattedStatus === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const filteredInvoices = invoices.filter((inv) => {
    const term = invSearchTerm.trim().toLowerCase();
    const matchesSearch =
      !term ||
      (inv.invoiceNo || "").toLowerCase().includes(term) ||
      (inv.customerName || "").toLowerCase().includes(term) ||
      (inv.salesOrder?.orderRef || "").toLowerCase().includes(term);

    const matchesStatus =
      invStatusFilter === "All" || inv.status === invStatusFilter;

    return matchesSearch && matchesStatus;
  });

  if (loading) {
    return (
      <div className="p-12 text-sm text-slate-500 flex items-center justify-center gap-2">
        <Loader2 className="animate-spin text-emerald-800" size={20} />
        Loading issuing & dispatch registry...
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* TOP HEADER */}
      <div className="print:hidden flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-4 sm:space-y-0">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {activeTab === "material"
              ? "Material Issuing"
              : "Sales Invoices & FG Dispatch"}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {activeTab === "material"
              ? "Track and manage production material issues and supplier damage returns."
              : "Generate sequential sales invoices (INV-) and dispatch finished goods from warehouse stock."}
          </p>
        </div>

        {activeTab === "material" ? (
          <button
            type="button"
            onClick={() => setIsManualModalOpen(true)}
            className="inline-flex items-center justify-center px-4 py-2.5 text-sm font-semibold text-white bg-emerald-900 hover:bg-emerald-800 active:bg-emerald-950 rounded-xl shadow-sm transition-all duration-200 gap-2 cursor-pointer"
          >
            <Plus size={18} />
            Issue / Return Materials
          </button>
        ) : (
          <button
            type="button"
            onClick={openNewInvoiceModal}
            className="inline-flex items-center justify-center px-4 py-2.5 text-sm font-semibold text-white bg-emerald-900 hover:bg-emerald-800 active:bg-emerald-950 rounded-xl shadow-sm transition-all duration-200 gap-2 cursor-pointer"
          >
            <Plus size={18} />
            Create Sales Invoice
          </button>
        )}
      </div>

      {/* TAB BAR */}
      <div className="print:hidden flex gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab("material")}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer bg-transparent ${
            activeTab === "material"
              ? "border-emerald-800 text-emerald-900"
              : "border-transparent text-slate-400 hover:text-slate-700"
          }`}
        >
          Raw Material Issuing (GI)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("invoice")}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer bg-transparent flex items-center gap-1.5 ${
            activeTab === "invoice"
              ? "border-emerald-800 text-emerald-900"
              : "border-transparent text-slate-400 hover:text-slate-700"
          }`}
        >
          <FileText size={15} /> Sales Invoice / FG Dispatch (INV)
        </button>
      </div>

      {/* ================================================================= */}
      {/* TAB 1: RAW MATERIAL ISSUING (GI) & SUPPLIER RETURNS               */}
      {/* ================================================================= */}
      {activeTab === "material" && (
        <div className="print:hidden space-y-6">
          <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex flex-col md:flex-row gap-4 justify-between items-center">
            <div className="relative w-full md:w-80">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
                <Search size={18} />
              </span>
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by Issue ID, Material, SO or GRN..."
                className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800 transition-all"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start md:self-auto overflow-x-auto w-full md:w-auto pb-2 md:pb-0">
              <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700">
                Issued: {completedIssueCount} · Draft: {pendingIssueCount}
              </span>
              {["All", "Fully Issued", "Draft / Pending"].map((label) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setStatusFilter(label)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    statusFilter === label
                      ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                      : "bg-slate-50 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {label === "All" ? "All Issues" : label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/75 border-b border-slate-100 text-slate-400 font-semibold uppercase tracking-wider text-[11px]">
                    <th className="p-4 px-6">Issue ID</th>
                    <th className="p-4 px-6">SO / GRN Ref</th>
                    <th className="p-4 px-6">Material Detail</th>
                    <th className="p-4 px-6">Color Shade</th>
                    <th className="p-4 px-6 text-right">Allocated Qty</th>
                    <th className="p-4 px-6">Target Warehouse</th>
                    <th className="p-4 px-6">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                  {filteredIssues.length > 0 ? (
                    filteredIssues.map((issue, idx) => {
                      const displayStatus =
                        issue.status === "PENDING_ISSUE"
                          ? "Draft / Pending"
                          : "Fully Issued";
                      const isSupplierReturn =
                        issue.issueCategory === "SUPPLIER_RETURN";

                      const isMultiItem =
                        Array.isArray(issue.items) && issue.items.length > 0;
                      const displayMaterial = isMultiItem
                        ? issue.items.length === 1
                          ? issue.items[0].material?.materialName || "Item"
                          : `${issue.items.length} Line Items (${issue.items
                              .slice(0, 2)
                              .map((i) => i.material?.materialName)
                              .filter(Boolean)
                              .join(
                                ", ",
                              )}${issue.items.length > 2 ? "..." : ""})`
                        : issue.material?.materialName || "Fabric Roll";

                      const displayColor = isMultiItem
                        ? issue.items.length === 1
                          ? issue.items[0].color?.name ||
                            issue.items[0].color?.colorName ||
                            "Default"
                          : "Multiple"
                        : issue.color?.name ||
                          issue.color?.colorName ||
                          "Default";

                      const displayColorCode = isMultiItem
                        ? issue.items.length === 1
                          ? issue.items[0].color?.code || "#ccc"
                          : null
                        : issue.color?.code || "#ccc";

                      const totalQty = isMultiItem
                        ? issue.items.reduce(
                            (s, i) => s + Number(i.issuedQty || i.qty || 0),
                            0,
                          )
                        : Number(issue.issuedQty || 0);

                      return (
                        <tr
                          key={issue._id || idx}
                          onClick={() =>
                            navigate(`/material-issuing/view/${issue._id}`)
                          }
                          className="hover:bg-slate-50/60 cursor-pointer transition-colors"
                        >
                          <td className="p-4 px-6 text-sm font-bold text-slate-800 uppercase">
                            {issue.issueNo
                              ? issue.issueNo
                              : issue._id
                                ? `ISS-${issue._id.slice(-6).toUpperCase()}`
                                : `ISS-NODE-${idx}`}
                            {isSupplierReturn && (
                              <span className="ml-2 px-1.5 py-0.5 text-[10px] rounded bg-rose-50 text-rose-700 border border-rose-200 font-bold">
                                SUP RET
                              </span>
                            )}
                          </td>
                          <td className="p-4 px-6">
                            {isSupplierReturn ? (
                              <span className="text-xs font-semibold text-rose-800 bg-rose-50 rounded-lg px-2.5 py-1 uppercase">
                                {issue.grnReference?.grnNo || "SUP-RETURN"}
                              </span>
                            ) : (
                              <span className="text-sm font-semibold text-emerald-900 bg-emerald-50/60 rounded-lg px-2.5 py-1 uppercase">
                                {issue.salesOrder?.orderRef || "SO-UNMAPPED"}
                              </span>
                            )}
                          </td>
                          <td className="p-4 px-6 text-sm text-slate-800 font-semibold">
                            {displayMaterial}
                            {!isMultiItem && (
                              <span className="text-xs text-slate-400 font-normal ml-1">
                                ({issue.size || "M"})
                              </span>
                            )}
                          </td>
                          <td className="p-4 px-6 text-sm flex items-center gap-2">
                            {displayColorCode && (
                              <span
                                className="w-3 h-3 rounded-full border border-slate-200 block shrink-0"
                                style={{
                                  backgroundColor: displayColorCode,
                                }}
                              ></span>
                            )}
                            {displayColor}
                          </td>
                          <td className="p-4 px-6 text-sm text-right font-bold text-slate-800">
                            {totalQty.toLocaleString()}
                          </td>
                          <td className="p-4 px-6 text-sm text-slate-600 font-medium">
                            {issue.warehouse?.warehouseName || "Main Store"}
                          </td>
                          <td className="p-4 px-6 text-sm">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                                displayStatus === "Fully Issued"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-amber-50 text-amber-700 border border-amber-200"
                              }`}
                            >
                              {displayStatus === "Fully Issued" ? (
                                <CheckCircle size={12} />
                              ) : (
                                <AlertCircle size={12} />
                              )}
                              {displayStatus}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td
                        colSpan="7"
                        className="py-16 text-center text-slate-400 italic bg-white"
                      >
                        No active material issuing records found matching
                        selection.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: SALES INVOICE / FG DISPATCH (INV)                          */}
      {/* ================================================================= */}
      {activeTab === "invoice" && (
        <div className="print:hidden space-y-6">
          <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex flex-col md:flex-row gap-4 justify-between items-center">
            <div className="relative w-full md:w-80">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
                <Search size={18} />
              </span>
              <input
                type="text"
                value={invSearchTerm}
                onChange={(e) => setInvSearchTerm(e.target.value)}
                placeholder="Search by Invoice No, Customer or SO..."
                className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800 transition-all"
              />
            </div>

            <div className="flex gap-2">
              {["All", "Completed", "Draft"].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setInvStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    invStatusFilter === st
                      ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                      : "bg-slate-50 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/75 border-b border-slate-100 text-slate-400 font-semibold uppercase tracking-wider text-[11px]">
                    <th className="p-4 px-6">Invoice No</th>
                    <th className="p-4 px-6">Date</th>
                    <th className="p-4 px-6">Customer</th>
                    <th className="p-4 px-6">Sales Order</th>
                    <th className="p-4 px-6">Dispatch Warehouse</th>
                    <th className="p-4 px-6 text-right">Total Value</th>
                    <th className="p-4 px-6">Status</th>
                    <th className="p-4 px-6 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-700 text-sm">
                  {filteredInvoices.length > 0 ? (
                    filteredInvoices.map((inv) => {
                      const isDone = inv.status === "Completed";
                      return (
                        <tr
                          key={inv._id}
                          onClick={() => openExistingInvoice(inv)}
                          className="hover:bg-slate-50/60 cursor-pointer transition-colors"
                        >
                          <td className="p-4 px-6 font-mono font-bold text-emerald-950">
                            {inv.invoiceNo}
                          </td>
                          <td className="p-4 px-6 text-slate-500">
                            {inv.invoiceDate}
                          </td>
                          <td className="p-4 px-6 font-semibold text-slate-800">
                            {inv.customerName}
                          </td>
                          <td className="p-4 px-6 text-xs text-slate-600">
                            {inv.salesOrder?.orderRef || "Direct"}
                          </td>
                          <td className="p-4 px-6 text-slate-600">
                            {inv.warehouse?.warehouseName || "FG Warehouse"}
                          </td>
                          <td className="p-4 px-6 text-right font-bold text-slate-900 tabular-nums">
                            LKR {Number(inv.grandTotal || 0).toLocaleString()}
                          </td>
                          <td className="p-4 px-6">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                                isDone
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                  : "bg-amber-50 text-amber-700 border border-amber-200"
                              }`}
                            >
                              {isDone ? (
                                <Lock size={11} />
                              ) : (
                                <AlertCircle size={12} />
                              )}
                              {inv.status}
                            </span>
                          </td>
                          <td
                            className="p-4 px-6 text-center"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {isDone ? (
                              <button
                                type="button"
                                onClick={() => setPrintInvoice(inv)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer border-none"
                              >
                                <Printer size={12} /> Print
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  handleDeleteDraftInvoice(
                                    inv._id,
                                    inv.invoiceNo,
                                  )
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold cursor-pointer"
                              >
                                <Trash2 size={12} /> Delete
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td
                        colSpan="8"
                        className="py-16 text-center text-slate-400 italic"
                      >
                        No sales invoices found. Click "Create Sales Invoice" to
                        dispatch finished goods.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MANUAL MATERIAL ISSUE & SUPPLIER RETURN MODAL */}
      {isManualModalOpen && (
        <div className="print:hidden fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl w-full max-w-2xl p-6 shadow-2xl animate-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold text-slate-900">
                {issueMode === "PRODUCTION"
                  ? "Manual Material Issue"
                  : "Supplier Return — Damage / Reject"}
              </h2>
              <button
                type="button"
                onClick={handleCloseManualModal}
                className="text-slate-400 hover:text-slate-600 transition-colors cursor-pointer bg-transparent border-none"
              >
                <X size={20} />
              </button>
            </div>

            {/* MODE SWITCHER */}
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl mb-5">
              <button
                type="button"
                onClick={() => setIssueMode("PRODUCTION")}
                className={`py-2 rounded-lg text-xs font-bold transition-all cursor-pointer border-none ${
                  issueMode === "PRODUCTION"
                    ? "bg-white text-emerald-900 shadow-xs"
                    : "bg-transparent text-slate-500 hover:text-slate-700"
                }`}
              >
                Production Issue (GI)
              </button>
              <button
                type="button"
                onClick={() => setIssueMode("SUPPLIER_RETURN")}
                className={`py-2 rounded-lg text-xs font-bold transition-all cursor-pointer border-none inline-flex items-center justify-center gap-1.5 ${
                  issueMode === "SUPPLIER_RETURN"
                    ? "bg-white text-rose-700 shadow-xs"
                    : "bg-transparent text-slate-500 hover:text-slate-700"
                }`}
              >
                <RotateCcw size={13} /> Supplier Return (Damage)
              </button>
            </div>

            <div className="overflow-y-auto flex-1 space-y-5 pr-1">
              {issueMode === "PRODUCTION" ? (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-500 mb-1">
                        Issue Date *
                      </label>
                      <input
                        type="date"
                        value={manualIssueForm.issueDate}
                        onChange={(e) =>
                          setManualIssueForm({
                            ...manualIssueForm,
                            issueDate: e.target.value,
                          })
                        }
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-emerald-800 transition-all"
                      />
                    </div>

                    <div ref={poDropdownRef} className="relative">
                      <label className="block text-xs font-bold text-slate-500 mb-1">
                        Search Production / Sales Order *
                      </label>
                      <div className="relative">
                        <Search
                          size={15}
                          className="absolute left-3 top-3 text-slate-400 pointer-events-none"
                        />
                        <input
                          type="text"
                          value={poSearchTerm}
                          onFocus={() => setIsPoDropdownOpen(true)}
                          onChange={(e) => {
                            setPoSearchTerm(e.target.value);
                            setIsPoDropdownOpen(true);
                            if (manualIssueForm.productionOrderId) {
                              setManualIssueForm((prev) => ({
                                ...prev,
                                productionOrderId: "",
                                salesOrderId: "",
                              }));
                              setPoBOMItems([]);
                            }
                          }}
                          placeholder="Search PRO-00001 or SO-00005..."
                          className="w-full pl-9 pr-8 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-emerald-800 transition-all"
                        />
                        {poSearchTerm && (
                          <button
                            type="button"
                            onClick={() => {
                              setPoSearchTerm("");
                              setIsPoDropdownOpen(false);
                              setManualIssueForm((prev) => ({
                                ...prev,
                                productionOrderId: "",
                                salesOrderId: "",
                              }));
                              setPoBOMItems([]);
                            }}
                            className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 bg-transparent border-none cursor-pointer"
                          >
                            <X size={16} />
                          </button>
                        )}
                      </div>

                      {isPoDropdownOpen && (
                        <div className="mt-1 max-h-48 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-lg divide-y divide-slate-100 z-30">
                          {filteredProductionOrders.length > 0 ? (
                            filteredProductionOrders.map((po) => {
                              const label = `${po.productionOrderNo}${
                                po.salesOrder?.orderRef
                                  ? ` - ${po.salesOrder.orderRef}`
                                  : ""
                              }`;
                              return (
                                <button
                                  key={po._id}
                                  type="button"
                                  onClick={() => {
                                    setPoSearchTerm(label);
                                    setIsPoDropdownOpen(false);
                                    handleProductionOrderChange(po._id);
                                  }}
                                  className="w-full px-3.5 py-2.5 text-left text-xs hover:bg-emerald-50 flex items-center justify-between bg-transparent border-none cursor-pointer"
                                >
                                  <span className="font-bold text-slate-800">
                                    {label}
                                  </span>
                                  {po.salesOrder?.buyerName && (
                                    <span className="text-slate-400">
                                      {po.salesOrder.buyerName}
                                    </span>
                                  )}
                                </button>
                              );
                            })
                          ) : (
                            <div className="px-3.5 py-3 text-xs text-slate-400 italic">
                              No pending production orders found.
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {poBOMItems.length > 0 && (
                    <div className="border border-slate-100 rounded-xl overflow-hidden mt-4">
                      <div className="bg-slate-50 px-4 py-2 border-b border-slate-100">
                        <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                          BOM Items to Issue (Balance Editable)
                        </span>
                      </div>
                      <div className="max-h-60 overflow-y-auto">
                        <table className="w-full text-left text-sm">
                          <thead className="bg-white border-b border-slate-100 text-xs font-semibold text-slate-400 sticky top-0">
                            <tr>
                              <th className="p-3 px-4">Material Detail</th>
                              <th className="p-3 px-4">Color Shade</th>
                              <th className="p-3 px-4 text-right">Remaining</th>
                              <th className="p-3 px-4 text-right w-28">
                                Issue Qty
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-50 text-slate-700 font-medium bg-white">
                            {poBOMItems.map((item, i) => (
                              <tr key={i} className="hover:bg-slate-50/50">
                                <td className="p-3 px-4">
                                  {item.materialName ||
                                    item.material?.materialName}
                                </td>
                                <td className="p-3 px-4 flex items-center gap-2">
                                  <span
                                    className="w-2.5 h-2.5 rounded-full border border-slate-200 block"
                                    style={{
                                      backgroundColor:
                                        item.color?.code ||
                                        item.colorCode ||
                                        "#ccc",
                                    }}
                                  ></span>
                                  {item.colorName ||
                                    item.color?.colorName ||
                                    "Default"}
                                </td>
                                <td className="p-3 px-4 text-right text-slate-500 font-mono text-xs">
                                  {Number(item.maxIssueQty ?? 0).toFixed(3)}
                                </td>
                                <td className="p-3 px-4 text-right">
                                  <input
                                    type="number"
                                    min="0"
                                    max={item.maxIssueQty}
                                    step="any"
                                    value={item.requiredQty ?? item.qty ?? 0}
                                    onChange={(e) =>
                                      handleBomQtyChange(i, e.target.value)
                                    }
                                    className="w-24 p-1.5 bg-slate-50 border border-slate-200 rounded text-right font-mono font-bold text-emerald-800"
                                  />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="grid grid-cols-1 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-500 mb-1">
                        Select Completed GRN (With Available Stock) *
                      </label>
                      <select
                        value={selectedReturnGrnId}
                        onChange={(e) => handleReturnGrnChange(e.target.value)}
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-rose-600 transition-all"
                      >
                        <option value="">
                          {availableReturnGrns.length > 0
                            ? "-- Choose GRN for Return --"
                            : "No GRNs with available returnable stock"}
                        </option>
                        {availableReturnGrns.map((grn) => (
                          <option key={grn._id} value={grn._id}>
                            {grn.grnNo}
                            {grn.supplier?.supplierName
                              ? ` · ${grn.supplier.supplierName}`
                              : ""}
                            {grn.invoiceNo ? ` (Inv: ${grn.invoiceNo})` : ""}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-500 mb-1">
                        Return Reason
                      </label>
                      <input
                        type="text"
                        value={returnReason}
                        onChange={(e) => setReturnReason(e.target.value)}
                        placeholder="e.g. Damaged material / color defect / wrong item"
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-rose-600"
                      />
                    </div>
                  </div>

                  {returnItems.length > 0 && (
                    <div className="border border-slate-100 rounded-xl overflow-hidden">
                      <div className="bg-rose-50/60 px-4 py-2 border-b border-rose-100">
                        <span className="text-xs font-bold text-rose-800 uppercase tracking-wider">
                          Available Items to Return
                        </span>
                      </div>
                      <div className="max-h-60 overflow-y-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-white border-b border-slate-100 font-semibold text-slate-400 sticky top-0">
                            <tr>
                              <th className="p-3">Material</th>
                              <th className="p-3">Color</th>
                              <th className="p-3 text-right">Available</th>
                              <th className="p-3 text-right w-28">
                                Return Qty
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-50 text-slate-700 font-medium bg-white">
                            {returnItems.map((it, idx) => (
                              <tr key={idx}>
                                <td className="p-3">
                                  <div className="font-semibold text-slate-800">
                                    {it.materialName}
                                  </div>
                                  <div className="text-[10px] text-slate-400">
                                    GRN:{" "}
                                    {Number(it.receivedQty || 0).toFixed(3)} ·
                                    Stock:{" "}
                                    {Number(it.liveStock || 0).toFixed(3)}
                                  </div>
                                </td>
                                <td className="p-3">{it.colorName}</td>
                                <td className="p-3 text-right font-bold text-emerald-700">
                                  {Number(it.maxReturnQty || 0).toFixed(3)}{" "}
                                  {it.uom}
                                </td>
                                <td className="p-3">
                                  <input
                                    type="number"
                                    min="0"
                                    max={it.maxReturnQty}
                                    step="any"
                                    value={it.returnQty}
                                    onChange={(e) =>
                                      handleReturnQtyChange(idx, e.target.value)
                                    }
                                    className="w-full p-1.5 bg-slate-50 border border-slate-200 rounded text-right font-mono font-bold text-rose-700"
                                  />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="flex justify-end gap-3 pt-4 mt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={handleCloseManualModal}
                className="px-4 py-2.5 bg-slate-100 text-slate-600 font-semibold rounded-xl text-sm hover:bg-slate-200 transition-all cursor-pointer"
              >
                Cancel
              </button>

              {issueMode === "PRODUCTION" ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleSaveManualIssue(false)}
                    disabled={
                      returnSubmitting ||
                      !manualIssueForm.productionOrderId ||
                      poBOMItems.every(
                        (it) => Number(it.requiredQty ?? it.qty ?? 0) <= 0,
                      )
                    }
                    className="px-4 py-2.5 bg-slate-200 text-slate-700 font-semibold rounded-xl text-sm hover:bg-slate-300 disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
                  >
                    Save as Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveManualIssue(true)}
                    disabled={
                      returnSubmitting ||
                      !manualIssueForm.productionOrderId ||
                      poBOMItems.every(
                        (it) => Number(it.requiredQty ?? it.qty ?? 0) <= 0,
                      )
                    }
                    className="px-4 py-2.5 bg-emerald-900 text-white font-semibold rounded-xl text-sm hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer inline-flex items-center gap-1.5"
                  >
                    {returnSubmitting && (
                      <Loader2 className="animate-spin" size={14} />
                    )}
                    Confirm & Issue
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => handleSaveSupplierReturn(true)}
                  disabled={
                    returnSubmitting ||
                    !selectedReturnGrnId ||
                    returnItems.every((it) => Number(it.returnQty || 0) <= 0)
                  }
                  className="px-4 py-2.5 bg-rose-700 text-white font-semibold rounded-xl text-sm hover:bg-rose-800 disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer inline-flex items-center gap-1.5"
                >
                  {returnSubmitting && (
                    <Loader2 className="animate-spin" size={14} />
                  )}
                  Confirm & Return Stock
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* CREATE / EDIT SALES INVOICE MODAL */}
      {isInvModalOpen && (
        <div className="print:hidden fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="p-5 border-b border-slate-100 flex justify-between items-center">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <FileText size={18} className="text-emerald-800" />
                {editingInvoiceNo
                  ? `Edit Draft Invoice (${editingInvoiceNo})`
                  : "New Sales Invoice / FG Dispatch"}
              </h2>
              <button
                type="button"
                onClick={() => setIsInvModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer bg-transparent border-none"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Invoice Date *
                  </label>
                  <input
                    type="date"
                    min={todayStr}
                    value={invForm.invoiceDate}
                    onChange={(e) =>
                      setInvForm({ ...invForm, invoiceDate: e.target.value })
                    }
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                  />
                </div>

                {/* Searchable Sales Order (Dropdown removed) */}
                <div ref={invSoDropdownRef} className="relative">
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Sales Order (Optional)
                  </label>
                  <div className="relative">
                    <Search
                      size={14}
                      className="absolute left-3 top-2.5 text-slate-400 pointer-events-none"
                    />
                    <input
                      type="text"
                      value={invSoSearchTerm}
                      onFocus={() => setIsInvSoDropdownOpen(true)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setInvSoSearchTerm(val);
                        setIsInvSoDropdownOpen(true);
                        if (!val.trim()) {
                          handleInvoiceSoChange("");
                        }
                      }}
                      placeholder="Search SO-00005 or buyer..."
                      className="w-full pl-8 pr-7 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-emerald-800"
                    />
                    {invSoSearchTerm && (
                      <button
                        type="button"
                        onClick={() => {
                          setInvSoSearchTerm("");
                          setIsInvSoDropdownOpen(false);
                          handleInvoiceSoChange("");
                        }}
                        className="absolute right-2 top-2.5 text-slate-400 hover:text-slate-600 bg-transparent border-none cursor-pointer"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>

                  {isInvSoDropdownOpen && (
                    <div className="mt-1 max-h-52 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-lg divide-y divide-slate-100 z-30">
                      <button
                        type="button"
                        onClick={() => {
                          setInvSoSearchTerm("");
                          setIsInvSoDropdownOpen(false);
                          handleInvoiceSoChange("");
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs hover:bg-slate-50 text-slate-600 font-semibold bg-transparent border-none cursor-pointer"
                      >
                        -- Direct Sale --
                      </button>
                      {filteredInvoiceSalesOrders.length > 0 ? (
                        filteredInvoiceSalesOrders.map((so) => {
                          const sum = getInvoiceSoSummary(so);
                          return (
                            <button
                              key={so._id}
                              type="button"
                              onClick={() => {
                                setInvSoSearchTerm(
                                  `${so.orderRef} - ${so.buyerName || ""}`,
                                );
                                setIsInvSoDropdownOpen(false);
                                handleInvoiceSoChange(so._id);
                              }}
                              className="w-full px-3.5 py-2 text-left text-xs hover:bg-emerald-50 flex items-center justify-between bg-transparent border-none cursor-pointer"
                            >
                              <div>
                                <div className="font-bold text-slate-800">
                                  {so.orderRef} - {so.buyerName || "Customer"}
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  Order: {sum.orderQty} · Invoiced:{" "}
                                  {sum.invoicedQty}
                                </div>
                              </div>
                              <span className="text-[11px] font-semibold text-emerald-800">
                                Bal: {sum.remainingQty}
                              </span>
                            </button>
                          );
                        })
                      ) : (
                        <div className="px-3.5 py-3 text-xs text-slate-400 italic">
                          No matching sales orders with remaining balance.
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Customer Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={invForm.customerName}
                    onChange={(e) =>
                      setInvForm({ ...invForm, customerName: e.target.value })
                    }
                    placeholder="Buyer / Customer"
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    FG Warehouse *
                  </label>
                  <select
                    required
                    value={invForm.warehouse}
                    onChange={(e) =>
                      setInvForm({ ...invForm, warehouse: e.target.value })
                    }
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-semibold text-emerald-950"
                  >
                    <option value="">-- Select Warehouse --</option>
                    {warehouses.map((w) => (
                      <option key={w._id} value={w._id}>
                        [{w.warehouseCode}] {w.warehouseName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* SELECTED SO BALANCE & STOCK SUMMARY */}
              {selectedInvoiceSo &&
                (() => {
                  const sum = getInvoiceSoSummary(selectedInvoiceSo);
                  return (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200 text-xs">
                      <div>
                        <span className="text-[10px] uppercase font-bold text-emerald-800/70 block">
                          SO Order Qty
                        </span>
                        <strong className="text-sm text-slate-900 tabular-nums">
                          {sum.orderQty.toLocaleString()} pcs
                        </strong>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold text-emerald-800/70 block">
                          Already Invoiced
                        </span>
                        <strong className="text-sm text-slate-700 tabular-nums">
                          {sum.invoicedQty.toLocaleString()} pcs
                        </strong>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold text-emerald-800/70 block">
                          Remaining to Issue
                        </span>
                        <strong className="text-sm text-emerald-900 tabular-nums">
                          {sum.remainingQty.toLocaleString()} pcs
                        </strong>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold text-emerald-800/70 block">
                          Live FG Stock{" "}
                          {invForm.warehouse ? "(Selected WH)" : "(All WH)"}
                        </span>
                        <strong className="text-sm text-slate-900 tabular-nums">
                          {sum.liveStockQty.toLocaleString()} pcs
                        </strong>
                      </div>
                    </div>
                  );
                })()}

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-bold">
                    <tr>
                      <th className="p-3 w-1/3">Finished Good Item *</th>
                      <th className="p-3">Color</th>
                      <th className="p-3 text-center w-20">UOM</th>
                      <th className="p-3 text-right w-24">Qty</th>
                      <th className="p-3 text-right w-32">Unit Price</th>
                      <th className="p-3 text-right w-28">Total</th>
                      <th className="p-3 w-10 text-center"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {invItems.map((row, idx) => {
                      const isBelowMin =
                        Number(row.minUnitPrice || 0) > 0 &&
                        Number(row.unitPrice || 0) <
                          Number(row.minUnitPrice || 0);

                      return (
                        <tr key={idx}>
                          <td className="p-2">
                            <select
                              value={row.finishedGood}
                              onChange={(e) =>
                                handleInvItemChange(
                                  idx,
                                  "finishedGood",
                                  e.target.value,
                                )
                              }
                              className="w-full p-2 bg-slate-50 border border-slate-200 rounded text-xs"
                            >
                              <option value="">
                                -- Select Finished Good --
                              </option>
                              {getAllowedItemsForInvoice().map((fg) => (
                                <option key={fg._id} value={fg._id}>
                                  [{fg.itemCode || fg.code}]{" "}
                                  {fg.itemName || fg.name}
                                  {fg.maxQty !== null && fg.maxQty !== undefined
                                    ? ` (Bal: ${fg.maxQty} · Stock: ${fg.stockQty ?? 0})`
                                    : ` (Stock: ${fg.stockQty ?? 0})`}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="p-2 text-slate-600 font-medium">
                            {getColorLabel(row.color)}
                          </td>
                          <td className="p-2 text-center text-slate-600 font-semibold">
                            {resolveUomLabel(row.uom)}
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              step="any"
                              min="0.01"
                              max={row.maxQty ?? undefined}
                              value={row.qty}
                              onChange={(e) =>
                                handleInvItemChange(idx, "qty", e.target.value)
                              }
                              className="w-full p-1.5 bg-slate-50 border border-slate-200 rounded text-right font-mono"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              step="any"
                              min={
                                Number(row.minUnitPrice || 0) > 0
                                  ? row.minUnitPrice
                                  : 0.01
                              }
                              value={row.unitPrice}
                              onChange={(e) =>
                                handleInvItemChange(
                                  idx,
                                  "unitPrice",
                                  e.target.value,
                                )
                              }
                              className={`w-full p-1.5 bg-slate-50 border rounded text-right font-mono ${
                                isBelowMin
                                  ? "border-rose-400 text-rose-700 ring-1 ring-rose-300"
                                  : "border-slate-200"
                              }`}
                            />
                            {Number(row.minUnitPrice || 0) > 0 && (
                              <span
                                className={`block text-[10px] text-right mt-0.5 ${
                                  isBelowMin
                                    ? "text-rose-600 font-semibold"
                                    : "text-slate-400"
                                }`}
                              >
                                Min: {Number(row.minUnitPrice).toFixed(2)}
                              </span>
                            )}
                          </td>
                          <td className="p-2 text-right font-mono font-bold text-slate-900">
                            {Number(row.totalPrice || 0).toLocaleString()}
                          </td>
                          <td className="p-2 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveInvRow(idx)}
                              className="text-slate-400 hover:text-rose-600 cursor-pointer bg-transparent border-none"
                            >
                              <X size={14} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <div className="p-2.5 bg-slate-50 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={handleAddInvRow}
                    className="px-3 py-1 bg-white border border-slate-200 rounded text-xs font-semibold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus size={13} /> Add Item Row
                  </button>
                </div>
              </div>

              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <input
                  type="text"
                  value={invForm.remarks}
                  onChange={(e) =>
                    setInvForm({ ...invForm, remarks: e.target.value })
                  }
                  placeholder="Invoice remarks / delivery note..."
                  className="w-full md:w-1/2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
                <div className="text-base font-bold text-slate-900">
                  Grand Total:{" "}
                  <span className="font-mono text-emerald-900 ml-2">
                    LKR {invGrandTotal.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-between items-center">
              <div>
                {editingInvoiceId && editingInvoiceStatus === "Draft" && (
                  <button
                    type="button"
                    onClick={() =>
                      handleDeleteDraftInvoice(
                        editingInvoiceId,
                        editingInvoiceNo,
                      )
                    }
                    className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 size={14} /> Delete Draft
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsInvModalOpen(false)}
                  className="px-4 py-2 bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={invSaving}
                  onClick={() => handleSaveInvoice("Draft")}
                  className="px-4 py-2 bg-slate-700 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Save size={14} /> Save Draft
                </button>
                <button
                  type="button"
                  disabled={invSaving}
                  onClick={() => handleSaveInvoice("Completed")}
                  className="px-5 py-2 bg-emerald-900 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {invSaving ? (
                    <Loader2 className="animate-spin" size={14} />
                  ) : (
                    <>
                      <Check size={14} /> Complete & Deduct Stock
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* COMPLETED SALES INVOICE PRINT VIEW */}
      {printInvoice && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-50 p-4 print:static print:inset-auto print:bg-white print:p-0 print:block">
          <div className="po-print-overlay bg-white w-full max-w-4xl rounded-xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col print:max-w-none print:max-h-none print:border-none print:rounded-none print:shadow-none">
            <div className="print:hidden p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50">
              <div className="text-xs font-semibold text-slate-600 flex items-center gap-2">
                <Lock size={14} className="text-emerald-700" /> Finalized Sales
                Invoice Print Preview
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border-none cursor-pointer"
                >
                  <Printer size={14} /> Print Invoice
                </button>
                <button
                  type="button"
                  onClick={() => setPrintInvoice(null)}
                  className="p-1.5 text-slate-500 hover:text-slate-800 bg-white border border-slate-200 rounded-lg cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="p-8 space-y-6 overflow-y-auto text-slate-900 print:p-0 print:overflow-visible">
              <PrintDocHeader
                docType="SALES_INVOICE"
                docNo={printInvoice.invoiceNo}
                date={printInvoice.invoiceDate}
                refLabel="SO REF"
                refValue={printInvoice.salesOrder?.orderRef || "DIRECT"}
                extraMeta={
                  printInvoice.createdBy
                    ? [{ label: "ISSUED BY", value: printInvoice.createdBy }]
                    : []
                }
                statusBadge={printInvoice.status}
              />

              <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-lg border border-slate-200 text-xs">
                <div>
                  <span className="text-slate-500 block uppercase font-semibold">
                    Customer / Buyer
                  </span>
                  <strong className="text-sm">
                    {printInvoice.customerName}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block uppercase font-semibold">
                    Sales Order / Warehouse
                  </span>
                  <span>
                    {printInvoice.salesOrder?.orderRef || "Direct"} ·{" "}
                    {printInvoice.warehouse?.warehouseName || "FG Warehouse"}
                  </span>
                </div>
              </div>

              <table className="w-full text-left text-xs border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-slate-100 uppercase">
                    <th className="p-2.5 border border-slate-300 w-10 text-center">
                      #
                    </th>
                    <th className="p-2.5 border border-slate-300">
                      Finished Good
                    </th>
                    <th className="p-2.5 border border-slate-300">Shade</th>
                    <th className="p-2.5 border border-slate-300 text-center">
                      UOM
                    </th>
                    <th className="p-2.5 border border-slate-300 text-right">
                      Qty
                    </th>
                    <th className="p-2.5 border border-slate-300 text-right">
                      Unit Price
                    </th>
                    <th className="p-2.5 border border-slate-300 text-right">
                      Total (LKR)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {(printInvoice.items || []).map((it, idx) => (
                    <tr key={idx}>
                      <td className="p-2.5 border border-slate-300 text-center">
                        {idx + 1}
                      </td>
                      <td className="p-2.5 border border-slate-300 font-medium">
                        {it.itemName || it.finishedGood?.itemName}{" "}
                        {it.itemCode ? `(${it.itemCode})` : ""}
                      </td>
                      <td className="p-2.5 border border-slate-300">
                        {it.color?.colorName || it.color?.name || "Default"}
                      </td>
                      <td className="p-2.5 border border-slate-300 text-center">
                        {resolveUomLabel(it.uom || it.finishedGood?.uom)}
                      </td>
                      <td className="p-2.5 border border-slate-300 text-right font-mono tabular-nums">
                        {Number(it.qty || 0).toLocaleString()}
                      </td>
                      <td className="p-2.5 border border-slate-300 text-right font-mono tabular-nums">
                        {Number(it.unitPrice || 0).toFixed(2)}
                      </td>
                      <td className="p-2.5 border border-slate-300 text-right font-mono font-semibold tabular-nums">
                        {Number(it.totalPrice || 0).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="flex justify-end">
                <div className="w-72 border-t-2 border-slate-900 pt-2 flex justify-between text-sm font-bold">
                  <span>GRAND TOTAL</span>
                  <span className="font-mono tabular-nums">
                    LKR {Number(printInvoice.grandTotal || 0).toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-8 pt-14 text-center text-[11px] uppercase font-semibold text-slate-600">
                <div className="border-t border-slate-400 pt-2">
                  Prepared By
                </div>
                <div className="border-t border-slate-400 pt-2">Checked By</div>
                <div className="border-t border-slate-400 pt-2">
                  Customer Signature
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MaterialIssuing;