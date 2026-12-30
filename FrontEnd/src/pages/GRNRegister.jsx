import React, { useState, useEffect, useRef } from "react";
import {
  Plus,
  Loader2,
  ClipboardCheck,
  X,
  Check,
  Printer,
  ArrowLeft,
  Search,
  Trash2,
  Send,
  RotateCcw,
  RefreshCw,
} from "lucide-react";
import API from "../api/axiosInstance";
import PrintDocHeader from "../components/PrintDocHeader";

const GRNRegister = () => {
  const [grnList, setGrnList] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [searchableItems, setSearchableItems] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [colors, setColors] = useState([]);
  const [uomList, setUomList] = useState([]);
  const [transactionTypes, setTransactionTypes] = useState([]);
  const [approvedPOs, setApprovedPOs] = useState([]);
  const [issuingList, setIssuingList] = useState([]);
  const [completedInvoices, setCompletedInvoices] = useState([]);
  const [completedPrintQueue, setCompletedPrintQueue] = useState([]);
  const [printPlanSearch, setPrintPlanSearch] = useState("");
  const [giSearch, setGiSearch] = useState("");
  const [poSearch, setPoSearch] = useState("");
  const [invSearch, setInvSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [workflows, setWorkflows] = useState([]);

  const [isListView, setIsListView] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isGridExpanded, setIsGridExpanded] = useState(false);
  const [isPrintView, setIsPrintView] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [initLoading, setInitLoading] = useState(false);

  const [openDropdownRow, setOpenDropdownRow] = useState(null);
  const dropdownContainerRef = useRef(null);

  const [grnId, setGrnId] = useState(null);
  const [activeStatus, setActiveStatus] = useState("Draft");
  const [activeCreatedBy, setActiveCreatedBy] = useState("");
  const [form, setForm] = useState({
    grnDate: new Date().toISOString().split("T")[0],
    grnType: "",
    purchaseOrder: "",
    materialIssuing: "",
    salesInvoice: "",
    printPlanIds: [],
    supplier: "",
    invoiceNo: "",
    vehicleNo: "",
    remarks: "",
    globalWarehouse: "",
    workflowTemplate: "",
  });

  const [items, setItems] = useState([]);
  const currentRole = (localStorage.getItem("userRole") || "")
    .trim()
    .toLowerCase();
  const isAdmin = currentRole === "admin";
  const currentUsername = localStorage.getItem("username") || "ADMIN";

  const isObjectId = (val) =>
    typeof val === "string" && /^[a-f\d]{24}$/i.test(val);

  const formatPoSerial = (po, fallbackId = "") => {
    if (po?.poNo && /^PO-\d+$/i.test(po.poNo)) return po.poNo;
    const rawId = po?._id || fallbackId;
    const tail =
      String(rawId || "")
        .slice(-5)
        .toUpperCase() || "00001";
    return `PO-${tail}`;
  };

  const resolveUomLabel = (uomVal, uoms = uomList) => {
    if (!uomVal) return "Pcs";
    if (typeof uomVal === "object") {
      return uomVal.abbreviation || uomVal.uomCode || uomVal.name || "Pcs";
    }
    if (isObjectId(uomVal)) {
      const matched = uoms.find((u) => String(u._id) === String(uomVal));
      return (
        matched?.abbreviation || matched?.uomCode || matched?.name || "Pcs"
      );
    }
    return uomVal;
  };

  const getWorkflowLabel = (wf) => {
    if (!wf) return "Workflow";
    return (
      wf.templateName ||
      wf.workflowName ||
      wf.name ||
      wf.title ||
      wf.label ||
      wf.code ||
      `Workflow (${String(wf._id || "")
        .slice(-6)
        .toUpperCase()})`
    );
  };

  const materialHasMappedColors = (materialId) => {
    if (!materialId) return false;
    const mat = searchableItems.find(
      (m) => String(m._id) === String(materialId),
    );
    return Array.isArray(mat?.colors) && mat.colors.length > 0;
  };

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (
        dropdownContainerRef.current &&
        !dropdownContainerRef.current.contains(e.target)
      ) {
        setOpenDropdownRow(null);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const loadGRNData = async () => {
    try {
      setLoading(true);
      const [
        grnRes,
        supRes,
        matRes,
        fgRes,
        whRes,
        colRes,
        uomRes,
        txRes,
        poRes,
        issRes,
        invRes,
        wfRes,
        printQueueRes,
      ] = await Promise.all([
        API.get("/grn").catch(() => ({ data: [] })),
        API.get("/suppliers").catch(() => ({ data: [] })),
        API.get("/materials").catch(() => ({ data: [] })),
        API.get("/finished-goods").catch(() => ({ data: [] })),
        API.get("/warehouses").catch(() => ({ data: [] })),
        API.get("/colors").catch(() => ({ data: [] })),
        API.get("/uoms").catch(() => ({ data: [] })),
        API.get("/transaction-types").catch(() => ({ data: [] })),
        API.get("/grn/approved-pos").catch(() => ({ data: [] })),
        API.get("/grn/issuing-records").catch(() => ({ data: [] })),
        API.get("/grn/completed-invoices").catch(() => ({ data: [] })),
        API.get("/workflows").catch(() => ({ data: [] })),
        API.get("/print-planning/completed-queue").catch(() => ({
          data: { data: [] },
        })),
      ]);

      const parsedUoms = Array.isArray(uomRes.data)
        ? uomRes.data
        : uomRes.data?.data || [];

      const combined = [
        ...(matRes.data || []).map((m) => ({
          _id: m._id,
          itemCode: m.materialCode || m.itemCode || "MAT",
          itemName: m.materialName || m.itemName || "Material",
          uom: m.uom,
          colors: m.colors || [],
          unitPrice: m.unitCost || m.unitPrice || 0,
          itemType: "Raw Material",
        })),
        ...(fgRes.data || []).map((f) => ({
          _id: f._id,
          itemCode: f.itemCode || f.code || "FG",
          itemName: f.itemName || f.name || "Finished Good",
          uom: f.uom,
          colors: f.colors || [],
          unitPrice: f.unitCost || f.unitPrice || 0,
          itemType: "Finished Good",
        })),
      ];

      const wfData = wfRes.data;
      setWorkflows(Array.isArray(wfData) ? wfData : wfData?.data || []);
      const txData = txRes.data;
      const parsedTxTypes = Array.isArray(txData) ? txData : txData?.data || [];
      const issData = issRes.data;
      const parsedIssuing = Array.isArray(issData)
        ? issData
        : issData?.data || [];
      const pqData = printQueueRes.data;
      const parsedPrintQueue = Array.isArray(pqData)
        ? pqData
        : pqData?.data || [];

      setGrnList(grnRes.data || []);
      setSuppliers(supRes.data || []);
      setSearchableItems(combined);
      setWarehouses(whRes.data || []);
      setColors(colRes.data || []);
      setUomList(parsedUoms);
      setTransactionTypes(parsedTxTypes);
      setApprovedPOs(poRes.data || []);
      setIssuingList(parsedIssuing);
      setCompletedInvoices(Array.isArray(invRes.data) ? invRes.data : []);
      setCompletedPrintQueue(parsedPrintQueue);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGRNData();
  }, []);

  const selectedTx = transactionTypes.find((t) => t._id === form.grnType);
  const isPrintOutputTx =
    selectedTx?.sourceType === "with_print_output" ||
    selectedTx?.requiresPrintOutput === true;
  const isInvoiceReturnTx =
    selectedTx?.sourceType === "with_invoice" ||
    selectedTx?.requiresInvoice === true ||
    (selectedTx?.code || "").toUpperCase() === "RET-SI";
  const isGiReturnTx =
    selectedTx?.sourceType === "with_issuing" ||
    selectedTx?.requiresIssuing === true ||
    (selectedTx?.code || "").toUpperCase() === "RET-GI";

  const getPoRemainingQty = (po) => {
    const poItems = Array.isArray(po?.items) ? po.items : [];
    if (poItems.length === 0) return 0;

    const receivedMap = new Map();
    for (const g of grnList) {
      if (g.status === "Draft") continue;
      if (
        String(g.purchaseOrder?._id || g.purchaseOrder || "") !== String(po._id)
      )
        continue;
      for (const gi of g.items || []) {
        const key = `${String(gi.material?._id || gi.material || "")}__${String(gi.color?._id || gi.color || "")}`;
        receivedMap.set(
          key,
          (receivedMap.get(key) || 0) + Number(gi.receivedQty || 0),
        );
      }
    }

    let rem = 0;
    for (const pi of poItems) {
      const matId = String(pi.material?._id || pi.material || "");
      const colId = String(pi.color?._id || pi.color || "");
      const orderedQty = Number(pi.orderedQty || pi.quantity || 0);
      const alreadyReceived = receivedMap.get(`${matId}__${colId}`) || 0;
      rem += Math.max(0, orderedQty - alreadyReceived);
    }
    return rem;
  };

  const getInvoiceRemainingQty = (inv) => {
    const invItems = Array.isArray(inv?.items) ? inv.items : [];
    if (invItems.length === 0) return 0;

    const returnedMap = new Map();
    for (const g of grnList) {
      if (g.status === "Draft") continue;
      if (
        String(g.salesInvoice?._id || g.salesInvoice || "") !== String(inv._id)
      )
        continue;
      for (const gi of g.items || []) {
        const key = `${String(gi.material?._id || gi.material || "")}__${String(gi.color?._id || gi.color || "")}`;
        returnedMap.set(
          key,
          (returnedMap.get(key) || 0) + Number(gi.receivedQty || 0),
        );
      }
    }

    let rem = 0;
    for (const it of invItems) {
      const fgId = String(it.finishedGood?._id || it.finishedGood || "");
      const colId = String(it.color?._id || it.color || "");
      const invQty = Number(it.qty || 0);
      const alreadyReturned = returnedMap.get(`${fgId}__${colId}`) || 0;
      rem += Math.max(0, invQty - alreadyReturned);
    }
    return rem;
  };

  const getGiRemainingQty = (iss) => {
    const lines =
      Array.isArray(iss.items) && iss.items.length > 0 ? iss.items : [iss];

    const issuedMap = new Map();
    for (const line of lines) {
      const mId = String(line.material?._id || line.material || "");
      const cId = String(
        line.color?._id || line.color || iss.color?._id || iss.color || "",
      );
      if (!mId) continue;
      const key = `${mId}__${cId}`;
      issuedMap.set(
        key,
        (issuedMap.get(key) || 0) + Number(line.issuedQty ?? line.qty ?? 0),
      );
    }

    const returnedMap = new Map();
    for (const g of grnList) {
      if (g.status === "Draft") continue;
      if (
        String(g.materialIssuing?._id || g.materialIssuing || "") !==
        String(iss._id)
      ) {
        continue;
      }
      for (const giLine of g.items || []) {
        const mId = String(giLine.material?._id || giLine.material || "");
        const cId = String(giLine.color?._id || giLine.color || "");
        if (!mId) continue;
        const key = `${mId}__${cId}`;
        returnedMap.set(
          key,
          (returnedMap.get(key) || 0) + Number(giLine.receivedQty || 0),
        );
      }
    }

    let remaining = 0;
    for (const [key, issuedQty] of issuedMap.entries()) {
      remaining += Math.max(0, issuedQty - (returnedMap.get(key) || 0));
    }
    return remaining;
  };

  const availableApprovedPOs = approvedPOs.filter(
    (po) => getPoRemainingQty(po) > 0,
  );
  const availableReturnInvoices = completedInvoices.filter(
    (inv) => getInvoiceRemainingQty(inv) > 0,
  );
  const availableGiRecords = issuingList.filter((iss) => {
    if (iss.issueCategory === "SUPPLIER_RETURN") return false;
    return getGiRemainingQty(iss) > 0;
  });

  const togglePrintPlanSelection = (planId) => {
    setForm((prev) => {
      const exists = prev.printPlanIds.includes(planId);
      return {
        ...prev,
        printPlanIds: exists
          ? prev.printPlanIds.filter((id) => id !== planId)
          : [...prev.printPlanIds, planId],
      };
    });
  };

  const getGrnRowReference = (g) => {
    if (g.salesInvoice?.invoiceNo) return `RET: ${g.salesInvoice.invoiceNo}`;
    const poId = g.purchaseOrder?._id || g.purchaseOrder;
    if (poId) {
      const matchedPo = approvedPOs.find((p) => String(p._id) === String(poId));
      return (
        g.purchaseOrder?.poNo ||
        matchedPo?.poNo ||
        `PO-${String(poId).slice(-6).toUpperCase()}`
      );
    }
    if (Array.isArray(g.sourcePlanIds) && g.sourcePlanIds.length > 0) {
      const refs = g.sourcePlanIds.map((id) => {
        const plan = completedPrintQueue.find((x) => x.planId === id);
        return (
          plan?.salesOrder?.orderRef || plan?.styleRef || String(id).slice(-6)
        );
      });
      return `PRINT: ${refs.join(", ")}`;
    }
    if (g.materialIssuing) {
      const issId = g.materialIssuing?._id || g.materialIssuing;
      return `ISS-${String(issId).slice(-6).toUpperCase()}`;
    }
    return "Direct";
  };

  const getGrnRowSupplier = (g) => {
    if (g.salesInvoice?.customerName) return g.salesInvoice.customerName;
    if (g.supplier?.supplierName) return g.supplier.supplierName;
    const poId = g.purchaseOrder?._id || g.purchaseOrder;
    if (poId) {
      const matchedPo = approvedPOs.find((p) => String(p._id) === String(poId));
      return formatPoSerial(matchedPo || g.purchaseOrder, poId);
    }
    return "Print Output / Direct";
  };

  const getReferenceLabel = () => {
    if (form.salesInvoice) {
      const inv = completedInvoices.find(
        (i) => String(i._id) === String(form.salesInvoice),
      );
      return `INV: ${inv?.invoiceNo || String(form.salesInvoice).slice(-6).toUpperCase()}`;
    }
    if (form.purchaseOrder) {
      const po = approvedPOs.find(
        (p) => String(p._id) === String(form.purchaseOrder),
      );
      return `PO: ${formatPoSerial(po, form.purchaseOrder)}`;
    }
    if (isPrintOutputTx && form.printPlanIds.length > 0) {
      const labels = form.printPlanIds.map((id) => {
        const p = completedPrintQueue.find((x) => x.planId === id);
        return p?.salesOrder?.orderRef || p?.styleRef || String(id).slice(-6);
      });
      return `PRINT REF: ${labels.join(", ")}`;
    }
    if (form.materialIssuing) {
      return `ISS: ${String(form.materialIssuing).slice(-6).toUpperCase()}`;
    }
    return "DIRECT";
  };

  const buildPoBalanceLines = (poId, warehouseId, excludeGrnId = null) => {
    const poObj = approvedPOs.find((p) => String(p._id) === String(poId));
    if (!poObj || !Array.isArray(poObj.items) || poObj.items.length === 0) {
      return [];
    }

    const receivedMap = new Map();
    for (const g of grnList) {
      if (excludeGrnId && String(g._id) === String(excludeGrnId)) continue;
      if (g.status !== "Completed") continue;
      if (
        String(g.purchaseOrder?._id || g.purchaseOrder || "") !== String(poId)
      )
        continue;

      for (const gi of g.items || []) {
        const key = `${String(gi.material?._id || gi.material || "")}__${String(gi.color?._id || gi.color || "")}`;
        receivedMap.set(
          key,
          (receivedMap.get(key) || 0) + Number(gi.receivedQty || 0),
        );
      }
    }

    return poObj.items
      .map((pi) => {
        const matId = String(pi.material?._id || pi.material || "");
        const colId = String(pi.color?._id || pi.color || "");
        const orderedQty = Number(pi.orderedQty || pi.quantity || 0);
        const alreadyReceived = receivedMap.get(`${matId}__${colId}`) || 0;
        const remainingQty = Math.max(0, orderedQty - alreadyReceived);
        if (remainingQty <= 0) return null;

        const matchedObj = searchableItems.find((m) => String(m._id) === matId);
        const unitPrice = Number(pi.unitPrice || matchedObj?.unitPrice || 0);

        return {
          material: matId,
          color: colId,
          uom: resolveUomLabel(pi.uom || matchedObj?.uom),
          receivedQty: remainingQty,
          unitPrice,
          totalPrice: remainingQty * unitPrice,
          storeLocation: warehouseId || form.globalWarehouse || "",
          searchQuery: matchedObj
            ? `[${matchedObj.itemCode}] ${matchedObj.itemName}`
            : pi.materialName || "",
        };
      })
      .filter(Boolean);
  };

  const handleRowClick = (grn) => {
    setGrnId(grn._id);
    setActiveStatus(grn.status || "Draft");
    setActiveCreatedBy(grn.createdBy || currentUsername);

    const warehouseId =
      grn.items?.[0]?.storeLocation?._id ||
      grn.items?.[0]?.storeLocation ||
      grn.globalWarehouse ||
      "";
    const poId = grn.purchaseOrder?._id || grn.purchaseOrder || "";

    setForm({
      grnDate: grn.grnDate || new Date().toISOString().split("T")[0],
      grnType: grn.grnType?._id || grn.grnType || "",
      purchaseOrder: poId,
      materialIssuing: grn.materialIssuing?._id || grn.materialIssuing || "",
      salesInvoice: grn.salesInvoice?._id || grn.salesInvoice || "",
      printPlanIds: Array.isArray(grn.sourcePlanIds) ? grn.sourcePlanIds : [],
      supplier: grn.supplier?._id || grn.supplier || "",
      invoiceNo: grn.invoiceNo || "",
      vehicleNo: grn.vehicleNo || "",
      remarks: grn.remarks || "",
      globalWarehouse: warehouseId,
      workflowTemplate: grn.workflowTemplate?._id || grn.workflowTemplate || "",
    });

    if (Array.isArray(grn.items) && grn.items.length > 0) {
      setItems(
        grn.items.map((item) => {
          const matObj =
            item.material && typeof item.material === "object"
              ? item.material
              : null;
          const matId = matObj
            ? String(matObj._id)
            : String(item.material || "");
          const matchedObj = searchableItems.find(
            (m) => String(m._id) === matId,
          );

          const code =
            matObj?.materialCode ||
            matObj?.itemCode ||
            matchedObj?.itemCode ||
            "";
          const name =
            matObj?.materialName ||
            matObj?.itemName ||
            matchedObj?.itemName ||
            item.materialName ||
            "";

          const qty = Number(item.receivedQty || 0);
          const unitPrice = Number(item.unitPrice || 0);

          return {
            ...item,
            material: matId,
            color: String(item.color?._id || item.color || ""),
            uom: resolveUomLabel(item.uom || matObj?.uom || matchedObj?.uom),
            receivedQty: qty,
            unitPrice,
            totalPrice: Number(item.totalPrice ?? qty * unitPrice),
            storeLocation: String(
              item.storeLocation?._id || item.storeLocation || warehouseId,
            ),
            searchQuery: code ? `[${code}] ${name}` : name || matId,
          };
        }),
      );
    } else {
      setItems([
        {
          material: "",
          color: "",
          uom: "Pcs",
          receivedQty: 0,
          unitPrice: 0,
          totalPrice: 0,
          storeLocation: warehouseId,
          searchQuery: "",
        },
      ]);
    }

    if (grn.status === "Completed") {
      setIsListView(false);
      setIsPrintView(true);
    } else {
      setIsListView(false);
      setIsGridExpanded(true);
    }
  };

  const handleReloadPoBalance = () => {
    if (activeStatus !== "Draft" || !form.purchaseOrder) return;
    const poLines = buildPoBalanceLines(
      form.purchaseOrder,
      form.globalWarehouse,
      grnId,
    );
    if (poLines.length === 0) {
      alert("No remaining PO balance items found.");
      return;
    }
    setItems(poLines);
  };

  const handleProceedToMaterialGrid = async (e) => {
    e.preventDefault();
    if (!form.globalWarehouse || !form.grnType) {
      alert("Please select both Target Warehouse and Transaction Type.");
      return;
    }

    if (isPrintOutputTx && form.printPlanIds.length === 0) {
      alert("Please select at least one completed print plan.");
      return;
    }

    try {
      setInitLoading(true);
      const initialPayload = {
        grnDate: form.grnDate,
        grnType: form.grnType,
        purchaseOrder: form.purchaseOrder || null,
        materialIssuing: form.materialIssuing || null,
        salesInvoice: form.salesInvoice || null,
        sourcePlanIds: isPrintOutputTx ? form.printPlanIds : [],
        supplier: isPrintOutputTx ? null : form.supplier || null,
        invoiceNo: form.invoiceNo,
        vehicleNo: form.vehicleNo,
        remarks: form.remarks,
        globalWarehouse: form.globalWarehouse,
        status: "Draft",
        items: [],
        grandTotal: 0,
        createdBy: currentUsername,
        workflowTemplate: form.workflowTemplate || null,
      };

      const res = await API.post("/grn/save", initialPayload);
      if (res.data && res.data._id) {
        setGrnId(res.data._id);
        setActiveStatus(res.data.status || "Draft");
      }

      let initialLines = [];

      if (form.purchaseOrder) {
        initialLines = buildPoBalanceLines(
          form.purchaseOrder,
          form.globalWarehouse,
        );
      } else if (form.salesInvoice) {
        const inv = completedInvoices.find(
          (i) => String(i._id) === String(form.salesInvoice),
        );

        const returnedMap = new Map();
        for (const g of grnList) {
          if (g.status === "Draft") continue;
          if (
            String(g.salesInvoice?._id || g.salesInvoice || "") !==
            String(form.salesInvoice)
          )
            continue;
          for (const gi of g.items || []) {
            const key = `${String(gi.material?._id || gi.material || "")}__${String(gi.color?._id || gi.color || "")}`;
            returnedMap.set(
              key,
              (returnedMap.get(key) || 0) + Number(gi.receivedQty || 0),
            );
          }
        }

        initialLines = (inv?.items || [])
          .map((it) => {
            const fgObj = it.finishedGood;
            const fgId = String(fgObj?._id || fgObj || "");
            if (!fgId) return null;

            const colId = String(it.color?._id || it.color || "");
            const invQty = Number(it.qty || 0);
            const alreadyReturned = returnedMap.get(`${fgId}__${colId}`) || 0;
            const remainingQty = Math.max(0, invQty - alreadyReturned);
            if (remainingQty <= 0) return null;

            const matchedItem = searchableItems.find(
              (m) => String(m._id) === fgId,
            );
            const unitPrice = Number(
              it.unitPrice ||
                fgObj?.unitCost ||
                fgObj?.unitPrice ||
                matchedItem?.unitPrice ||
                0,
            );

            return {
              material: fgId,
              color: colId,
              uom: resolveUomLabel(it.uom || fgObj?.uom || matchedItem?.uom),
              receivedQty: remainingQty,
              unitPrice,
              totalPrice: remainingQty * unitPrice,
              storeLocation:
                inv?.warehouse?._id || inv?.warehouse || form.globalWarehouse,
              searchQuery: `[${it.itemCode || fgObj?.itemCode || matchedItem?.itemCode || "FG"}] ${it.itemName || fgObj?.itemName || matchedItem?.itemName || "Item"}`,
            };
          })
          .filter(Boolean);
      } else if (form.materialIssuing) {
        const gi = issuingList.find(
          (i) => String(i._id) === String(form.materialIssuing),
        );
        if (gi) {
          const returnedMap = new Map();
          for (const g of grnList) {
            if (g.status === "Draft") continue;
            if (
              String(g.materialIssuing?._id || g.materialIssuing || "") !==
              String(form.materialIssuing)
            )
              continue;
            for (const giLine of g.items || []) {
              const key = `${String(giLine.material?._id || giLine.material || "")}__${String(giLine.color?._id || giLine.color || "")}`;
              returnedMap.set(
                key,
                (returnedMap.get(key) || 0) + Number(giLine.receivedQty || 0),
              );
            }
          }

          const lines =
            Array.isArray(gi.items) && gi.items.length > 0 ? gi.items : [gi];

          initialLines = lines
            .map((line) => {
              const matObj = line.material;
              const matId = String(matObj?._id || matObj || "");
              if (!matId) return null;

              const colId = String(
                line.color?._id ||
                  line.color ||
                  gi.color?._id ||
                  gi.color ||
                  "",
              );
              const issuedQty = Number(line.issuedQty ?? line.qty ?? 0);
              const alreadyReturned =
                returnedMap.get(`${matId}__${colId}`) || 0;
              const remainingQty = Math.max(0, issuedQty - alreadyReturned);
              if (remainingQty <= 0) return null;

              const matchedItem = searchableItems.find(
                (m) => String(m._id) === matId,
              );
              const unitPrice = Number(
                line.unitPrice ??
                  matObj?.unitCost ??
                  matObj?.unitPrice ??
                  matchedItem?.unitPrice ??
                  0,
              );

              return {
                material: matId,
                color: colId,
                uom: resolveUomLabel(
                  line.uom || matObj?.uom || matchedItem?.uom,
                ),
                receivedQty: remainingQty,
                unitPrice,
                totalPrice: remainingQty * unitPrice,
                storeLocation:
                  line.warehouse?._id ||
                  line.warehouse ||
                  gi.warehouse?._id ||
                  gi.warehouse ||
                  form.globalWarehouse,
                searchQuery: matchedItem
                  ? `[${matchedItem.itemCode}] ${matchedItem.itemName}`
                  : `[${matObj?.materialCode || "MAT"}] ${matObj?.materialName || "Material"}`,
              };
            })
            .filter(Boolean);
        }
      } else if (isPrintOutputTx) {
        const selectedPlans = completedPrintQueue.filter((p) =>
          form.printPlanIds.includes(p.planId),
        );
        const fgOnlyItems = searchableItems.filter(
          (it) => it.itemType === "Finished Good",
        );

        initialLines = selectedPlans.map((p) => {
          const soItems = p.salesOrder?.items || [];
          const planStyle = (p.styleRef || "").trim().toLowerCase();
          const matchedSoItem =
            soItems.find((si) => {
              const siRef = String(
                si.itemCode || si.styleRef || si.finishedGood?.itemCode || "",
              )
                .trim()
                .toLowerCase();
              return planStyle && siRef === planStyle;
            }) || soItems[0];

          const candidateKeys = [
            matchedSoItem?.finishedGood?._id,
            matchedSoItem?.material?._id,
            matchedSoItem?.itemId,
            matchedSoItem?.itemCode,
            matchedSoItem?.styleRef,
            matchedSoItem?.itemName,
            p.styleRef,
          ]
            .filter(Boolean)
            .map((v) => String(v).trim().toLowerCase());

          const matchedFg =
            fgOnlyItems.find((it) => {
              const idMatch = candidateKeys.includes(
                String(it._id).toLowerCase(),
              );
              const codeMatch = candidateKeys.includes(
                String(it.itemCode || "")
                  .trim()
                  .toLowerCase(),
              );
              const nameMatch = candidateKeys.some(
                (k) =>
                  k.length > 2 &&
                  String(it.itemName || "")
                    .toLowerCase()
                    .includes(k),
              );
              return idMatch || codeMatch || nameMatch;
            }) || null;

          const qty = Number(p.goodQty || 0);
          const price = Number(
            matchedFg?.unitPrice || matchedSoItem?.unitPrice || 0,
          );

          return {
            material: matchedFg?._id || "",
            color:
              matchedSoItem?.color?._id ||
              matchedSoItem?.color ||
              p.colorId ||
              "",
            uom: resolveUomLabel(matchedFg?.uom || matchedSoItem?.uom),
            receivedQty: qty,
            unitPrice: price,
            totalPrice: qty * price,
            storeLocation: form.globalWarehouse,
            searchQuery: matchedFg
              ? `[${matchedFg.itemCode}] ${matchedFg.itemName}`
              : matchedSoItem?.itemName ||
                matchedSoItem?.itemCode ||
                p.styleRef ||
                "",
            sourcePlanId: p.planId,
          };
        });
      }

      if (initialLines.length === 0) {
        initialLines = [
          {
            material: "",
            color: "",
            uom: "Pcs",
            receivedQty: 0,
            unitPrice: 0,
            totalPrice: 0,
            storeLocation: form.globalWarehouse,
            searchQuery: "",
          },
        ];
      }

      setActiveStatus("Draft");
      setActiveCreatedBy(currentUsername);
      setIsModalOpen(false);
      setIsListView(false);
      setIsGridExpanded(true);
      setItems(initialLines);
    } catch (err) {
      alert("Failed to initialize GRN header.");
    } finally {
      setInitLoading(false);
    }
  };

  const handleItemSelect = (index, selectedItem) => {
    if (activeStatus !== "Draft") return;
    const updatedItems = [...items];
    const existingQty = Number(updatedItems[index].receivedQty || 0);
    const price = Number(selectedItem.unitPrice || 0);

    updatedItems[index].material = selectedItem._id;
    updatedItems[index].color = "";
    updatedItems[index].uom = resolveUomLabel(selectedItem.uom);
    updatedItems[index].unitPrice = price;
    updatedItems[index].totalPrice = existingQty * price;
    updatedItems[index].searchQuery =
      `[${selectedItem.itemCode}] ${selectedItem.itemName}`;

    setItems(updatedItems);
    setOpenDropdownRow(null);
  };

  const handleItemRowChange = (index, field, value) => {
    if (activeStatus !== "Draft") return;
    const updatedItems = [...items];
    updatedItems[index][field] = value;

    const qty = Number(updatedItems[index].receivedQty || 0);
    const price = Number(updatedItems[index].unitPrice || 0);
    updatedItems[index].totalPrice = qty * price;
    setItems(updatedItems);
  };

  const handleRemoveItemRow = (index) => {
    if (activeStatus !== "Draft") return;
    setItems((prev) => {
      const next = prev.filter((_, i) => i !== index);
      if (next.length > 0) return next;
      return [
        {
          material: "",
          color: "",
          uom: "Pcs",
          receivedQty: 0,
          unitPrice: 0,
          totalPrice: 0,
          storeLocation: form.globalWarehouse || "",
          searchQuery: "",
        },
      ];
    });
    setOpenDropdownRow(null);
  };

  const getFilteredColorsForMaterial = (materialId) => {
    if (!materialId) return [];
    const selectedMat = searchableItems.find((m) => m._id === materialId);
    if (selectedMat?.colors?.length > 0) {
      return colors.filter((c) =>
        selectedMat.colors.some((mc) => String(mc._id || mc) === String(c._id)),
      );
    }
    return colors;
  };

  const grandTotal = items.reduce(
    (sum, item) => sum + Number(item.totalPrice || 0),
    0,
  );

  const handlePostGRN = async (targetStatus) => {
    const resolveMaterialId = (it) => {
      const raw = it?.material?._id || it?.material || it?.materialId || "";
      const str = String(raw || "").trim();
      if (isObjectId(str)) return str;

      const q = String(it?.searchQuery || it?.materialName || "")
        .trim()
        .toLowerCase();
      if (!q) return "";
      const codeMatch = q.match(/^\[([^\]]+)\]/);
      const code = codeMatch ? codeMatch[1].trim().toLowerCase() : "";

      const matched = searchableItems.find((m) => {
        const mCode = String(m.itemCode || "").trim().toLowerCase();
        const mName = String(m.itemName || "").trim().toLowerCase();
        if (code && mCode === code) return true;
        return mName && (q === mName || q.includes(mName));
      });

      return matched?._id ? String(matched._id) : "";
    };

    const normalizedItems = items.map((it) => {
      const matId = resolveMaterialId(it);
      const colRaw = it?.color?._id || it?.color || "";
      const colId = isObjectId(String(colRaw)) ? String(colRaw) : null;
      const qty = Number(it?.receivedQty ?? it?.qty ?? 0);
      const price = Number(it?.unitPrice ?? 0);
      const total =
        it?.totalPrice !== undefined && it?.totalPrice !== null
          ? Number(it.totalPrice)
          : qty * price;

      return {
        material: matId,
        color: colId,
        uom: it?.uom || "Pcs",
        receivedQty: qty,
        unitPrice: price,
        totalPrice: total,
        storeLocation: it?.storeLocation || form.globalWarehouse || null,
        sourcePlanId: it?.sourcePlanId || null,
      };
    });

    const validItems = normalizedItems.filter((i) => Boolean(i.material));

    if (targetStatus !== "Draft" && validItems.length === 0) {
      alert("Please keep at least one valid line item before submitting.");
      return;
    }

    if (targetStatus === "Pending Approval" || targetStatus === "Completed") {
      const missingColorIdx = validItems.findIndex(
        (i) => materialHasMappedColors(i.material) && !i.color,
      );
      if (missingColorIdx !== -1) {
        alert(
          `Please select a Color / Shade for row ${missingColorIdx + 1} before submitting.`,
        );
        return;
      }

      const invalidQtyIdx = validItems.findIndex(
        (i) => Number(i.receivedQty || 0) <= 0,
      );
      if (invalidQtyIdx !== -1) {
        alert(`Qty must be greater than 0 for row ${invalidQtyIdx + 1}.`);
        return;
      }

      const invalidPriceIdx = validItems.findIndex(
        (i) => Number(i.unitPrice || 0) <= 0,
      );
      if (invalidPriceIdx !== -1) {
        alert(
          `Unit Cost / Price must be greater than 0 for row ${invalidPriceIdx + 1}.`,
        );
        return;
      }
    }

    try {
      setSubmitting(true);
      const computedGrandTotal = validItems.reduce(
        (s, i) => s + Number(i.totalPrice || 0),
        0,
      );

      const res = await API.post("/grn/save", {
        grnId,
        grnDate: form.grnDate,
        grnType: form.grnType,
        purchaseOrder: form.purchaseOrder || null,
        materialIssuing: form.materialIssuing || null,
        salesInvoice: form.salesInvoice || null,
        sourcePlanIds: isPrintOutputTx ? form.printPlanIds : [],
        supplier: isPrintOutputTx ? null : form.supplier || null,
        invoiceNo: form.invoiceNo,
        vehicleNo: form.vehicleNo,
        remarks: form.remarks,
        globalWarehouse: form.globalWarehouse,
        workflowTemplate: form.workflowTemplate || null,
        items: validItems,
        grandTotal: Number(computedGrandTotal),
        status: targetStatus,
        createdBy: activeCreatedBy || currentUsername,
      });

      if (res.data?._id) {
        setGrnId(res.data._id);
        setActiveStatus(res.data.status || targetStatus);
        setGrnList((prev) =>
          prev.map((g) =>
            String(g._id) === String(res.data._id)
              ? { ...g, ...res.data, items: res.data.items ?? validItems }
              : g,
          ),
        );
      }

      alert(`GRN saved as ${targetStatus}!`);
      resetViews();
    } catch (err) {
      alert(err.response?.data?.message || "Failed to save GRN.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprovalAction = async (action) => {
    if (!grnId) return;
    const msg =
      action === "approve"
        ? "Approve this GRN and update warehouse stock?"
        : "Reject this GRN and return it to Draft?";
    if (!window.confirm(msg)) return;

    try {
      setSubmitting(true);
      await API.put(`/grn/${grnId}/approval`, {
        action,
        approvedBy: currentUsername,
      });
      alert(
        action === "approve"
          ? "GRN approved and stock updated!"
          : "GRN returned to Draft.",
      );
      resetViews();
    } catch (err) {
      alert(err.response?.data?.message || "Approval action failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteDraft = async (targetId, grnNo = "") => {
    if (!targetId) return;
    if (!window.confirm(`Delete draft GRN ${grnNo ? `(${grnNo})` : ""}?`))
      return;

    try {
      setSubmitting(true);
      await API.delete(`/grn/${targetId}`);
      alert("Draft GRN deleted!");
      resetViews();
    } catch (err) {
      alert(err.response?.data?.message || "Failed to delete draft GRN.");
    } finally {
      setSubmitting(false);
    }
  };

  const resetViews = () => {
    setGrnId(null);
    setActiveCreatedBy("");
    setPrintPlanSearch("");
    setGiSearch("");
    setPoSearch("");
    setInvSearch("");
    setOpenDropdownRow(null);
    setIsGridExpanded(false);
    setIsPrintView(false);
    setIsModalOpen(false);
    setIsListView(true);
    setForm({
      grnDate: new Date().toISOString().split("T")[0],
      grnType: "",
      purchaseOrder: "",
      materialIssuing: "",
      salesInvoice: "",
      printPlanIds: [],
      supplier: "",
      invoiceNo: "",
      vehicleNo: "",
      remarks: "",
      globalWarehouse: "",
      workflowTemplate: "",
    });
    setItems([]);
    loadGRNData();
  };

  const getStatusColor = (status) => {
    if (status === "Completed")
      return "bg-emerald-50 border-emerald-200 text-emerald-700 font-bold";
    if (status === "Pending Approval")
      return "bg-amber-50 border-amber-200 text-amber-700 font-bold";
    return "bg-slate-100 border-slate-200 text-slate-600 font-medium";
  };

  const isPoAttached = Boolean(form.purchaseOrder);

  return (
    <div className="w-full space-y-6 text-sm font-normal text-slate-700 animate-in fade-in duration-200">
      {isListView && (
        <div className="flex justify-between items-center bg-white p-5 rounded-xl border border-slate-100">
          <div>
            <h2 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
              <ClipboardCheck className="text-emerald-900" size={20} /> Goods
              Received Note (GRN) & Returns
            </h2>
            <p className="text-slate-400 text-xs mt-0.5">
              Manage inbound receipts, print outputs, SI/GI returns, and
              approval workflows.
            </p>
          </div>
          <button
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-emerald-900 hover:bg-emerald-800 rounded-lg shadow-xs gap-2 cursor-pointer"
          >
            <Plus size={16} /> Process GRN / Return
          </button>
        </div>
      )}

      {isListView && (
        <div className="bg-white rounded-xl border border-slate-100 overflow-hidden">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-slate-400 font-semibold uppercase tracking-wider text-[11px]">
                <th className="py-4 px-5">GRN NO</th>
                <th className="py-4 px-5">TYPE</th>
                <th className="py-4 px-5">REF</th>
                <th className="py-4 px-5">DATE</th>
                <th className="py-4 px-5">PARTY</th>
                <th className="py-4 px-5">INVOICE NO</th>
                <th className="py-4 px-5 text-right">TOTAL</th>
                <th className="py-4 px-5">STATUS</th>
                <th className="py-4 px-5 text-center">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {grnList.map((g) => (
                <tr
                  key={g._id}
                  onClick={() => handleRowClick(g)}
                  className="hover:bg-slate-50 cursor-pointer transition-colors"
                >
                  <td className="py-4 px-5 font-bold text-emerald-950">
                    {g.grnNo}
                  </td>
                  <td className="py-4 px-5 font-semibold text-emerald-800">
                    {g.grnType?.typeName || "General"}
                  </td>
                  <td className="py-4 px-5 font-mono text-xs text-slate-700">
                    {getGrnRowReference(g)}
                  </td>
                  <td className="py-4 px-5 text-slate-500">{g.grnDate}</td>
                  <td className="py-4 px-5 text-slate-800">
                    {getGrnRowSupplier(g)}
                  </td>
                  <td className="py-4 px-5 text-slate-600 font-semibold">
                    {g.invoiceNo}
                  </td>
                  <td className="py-4 px-5 text-right font-bold text-slate-800">
                    LKR {Number(g.grandTotal || 0).toLocaleString()}
                  </td>
                  <td className="py-4 px-5">
                    <span
                      className={`px-2 py-0.5 border rounded text-xs uppercase ${getStatusColor(g.status)}`}
                    >
                      {g.status || "Draft"}
                    </span>
                  </td>
                  <td
                    className="py-4 px-5 text-center"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {g.status === "Draft" ? (
                      <button
                        type="button"
                        onClick={() => handleDeleteDraft(g._id, g.grnNo)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold cursor-pointer"
                      >
                        <Trash2 size={12} /> Delete
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-300">-</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white w-full max-w-lg rounded-xl flex flex-col shadow-2xl border border-slate-100 max-h-[90vh]">
            <div className="p-4 border-b flex justify-between items-center border-slate-100">
              <h3 className="text-sm font-semibold text-slate-800">
                Initialize GRN / Return
              </h3>
              <button
                onClick={resetViews}
                className="text-slate-400 hover:text-slate-600 font-bold cursor-pointer bg-transparent border-none"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={handleProceedToMaterialGrid}
              className="p-5 space-y-4 overflow-y-auto"
            >
              <div className="space-y-1">
                <label className="block text-[11px] text-slate-400 font-medium uppercase">
                  Transaction Type *
                </label>
                <select
                  required
                  value={form.grnType}
                  onChange={(e) => {
                    setPrintPlanSearch("");
                    setGiSearch("");
                    setPoSearch("");
                    setInvSearch("");
                    setForm({
                      ...form,
                      grnType: e.target.value,
                      purchaseOrder: "",
                      materialIssuing: "",
                      salesInvoice: "",
                      printPlanIds: [],
                    });
                  }}
                  className="w-full px-3 py-2 bg-slate-50 border rounded-lg text-sm h-10 font-bold text-emerald-950"
                >
                  <option value="">Select Transaction Type</option>
                  {transactionTypes.map((t) => (
                    <option key={t._id} value={t._id}>
                      {t.typeName} ({t.code})
                    </option>
                  ))}
                </select>
              </div>

              {(selectedTx?.sourceType === "with_po" ||
                selectedTx?.requiresPO) && (
                <div className="space-y-1.5 relative">
                  <label className="block text-[11px] text-slate-400 font-medium uppercase">
                    Search Purchase Order (PO) *
                  </label>
                  <div className="flex items-center bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2">
                    <Search
                      size={14}
                      className="text-slate-400 mr-2 shrink-0"
                    />
                    <input
                      type="text"
                      value={poSearch}
                      onChange={(e) => {
                        setPoSearch(e.target.value);
                        if (form.purchaseOrder) {
                          setForm((prev) => ({
                            ...prev,
                            purchaseOrder: "",
                            supplier: "",
                          }));
                        }
                      }}
                      placeholder="Search PO No or supplier..."
                      className="w-full bg-transparent text-xs focus:outline-none font-semibold text-slate-800"
                    />
                    {form.purchaseOrder && (
                      <button
                        type="button"
                        onClick={() => {
                          setForm((prev) => ({
                            ...prev,
                            purchaseOrder: "",
                            supplier: "",
                          }));
                          setPoSearch("");
                        }}
                        className="text-slate-400 hover:text-slate-700 bg-transparent border-none cursor-pointer p-0"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>

                  {!form.purchaseOrder && poSearch.trim().length > 0 && (
                    <div className="mt-1 max-h-44 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-lg divide-y divide-slate-100">
                      {availableApprovedPOs
                        .filter((po) => {
                          const s = poSearch.trim().toLowerCase();
                          if (!s || s === "po") return true;
                          const displayNo = formatPoSerial(po).toLowerCase();
                          return (
                            displayNo.includes(s) ||
                            String(po._id || "")
                              .toLowerCase()
                              .includes(s) ||
                            (po.supplierName || "").toLowerCase().includes(s)
                          );
                        })
                        .map((po) => {
                          const remQty = getPoRemainingQty(po);
                          const label = formatPoSerial(po);
                          return (
                            <button
                              key={po._id}
                              type="button"
                              onClick={() => {
                                setForm((prev) => ({
                                  ...prev,
                                  purchaseOrder: po._id,
                                  supplier:
                                    po.supplier?._id || po.supplier || "",
                                }));
                                setPoSearch(
                                  `${label} · ${po.supplierName || "Supplier"} · Bal: ${remQty}`,
                                );
                              }}
                              className="w-full px-3 py-2 text-left text-xs hover:bg-emerald-50 flex items-center justify-between bg-transparent border-none cursor-pointer"
                            >
                              <span className="font-semibold text-slate-800">
                                {label} · {po.supplierName || "Supplier"}
                              </span>
                              <span className="text-emerald-800 font-bold">
                                Bal: {remQty}
                              </span>
                            </button>
                          );
                        })}
                    </div>
                  )}
                </div>
              )}

              {isInvoiceReturnTx && (
                <div className="space-y-1.5 relative">
                  <label className="block text-[11px] text-slate-400 font-medium uppercase">
                    Search Completed Sales Invoice (SI Return) *
                  </label>
                  <div className="flex items-center bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2">
                    <Search
                      size={14}
                      className="text-slate-400 mr-2 shrink-0"
                    />
                    <input
                      type="text"
                      value={invSearch}
                      onChange={(e) => {
                        setInvSearch(e.target.value);
                        if (form.salesInvoice) {
                          setForm((prev) => ({ ...prev, salesInvoice: "" }));
                        }
                      }}
                      placeholder="Search Invoice No or customer..."
                      className="w-full bg-transparent text-xs focus:outline-none font-semibold text-slate-800"
                    />
                    {form.salesInvoice && (
                      <button
                        type="button"
                        onClick={() => {
                          setForm((prev) => ({ ...prev, salesInvoice: "" }));
                          setInvSearch("");
                        }}
                        className="text-slate-400 hover:text-slate-700 bg-transparent border-none cursor-pointer p-0"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>

                  {!form.salesInvoice && invSearch.trim().length > 0 && (
                    <div className="mt-1 max-h-44 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-lg divide-y divide-slate-100">
                      {availableReturnInvoices
                        .filter((inv) => {
                          const s = invSearch.toLowerCase();
                          return (
                            (inv.invoiceNo || "").toLowerCase().includes(s) ||
                            (inv.customerName || "").toLowerCase().includes(s)
                          );
                        })
                        .map((inv) => {
                          const remQty = getInvoiceRemainingQty(inv);
                          return (
                            <button
                              key={inv._id}
                              type="button"
                              onClick={() => {
                                setForm((prev) => ({
                                  ...prev,
                                  salesInvoice: inv._id,
                                  invoiceNo: inv.invoiceNo || prev.invoiceNo,
                                }));
                                setInvSearch(
                                  `${inv.invoiceNo} - ${inv.customerName} · Bal: ${remQty}`,
                                );
                              }}
                              className="w-full px-3 py-2 text-left text-xs hover:bg-emerald-50 flex items-center justify-between bg-transparent border-none cursor-pointer"
                            >
                              <span className="font-semibold text-slate-800">
                                {inv.invoiceNo} - {inv.customerName}
                              </span>
                              <span className="text-emerald-800 font-bold">
                                Bal: {remQty}
                              </span>
                            </button>
                          );
                        })}
                    </div>
                  )}
                </div>
              )}

              {isGiReturnTx && (
                <div className="space-y-1.5 relative">
                  <label className="block text-[11px] text-slate-400 font-medium uppercase">
                    Search Material Issue (GI Return) *
                  </label>
                  <div className="flex items-center bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2">
                    <Search
                      size={14}
                      className="text-slate-400 mr-2 shrink-0"
                    />
                    <input
                      type="text"
                      value={giSearch}
                      onChange={(e) => {
                        setGiSearch(e.target.value);
                        if (form.materialIssuing) {
                          setForm((prev) => ({ ...prev, materialIssuing: "" }));
                        }
                      }}
                      placeholder="Search GI No, SO Ref, or material..."
                      className="w-full bg-transparent text-xs focus:outline-none font-semibold text-slate-800"
                    />
                    {form.materialIssuing && (
                      <button
                        type="button"
                        onClick={() => {
                          setForm((prev) => ({ ...prev, materialIssuing: "" }));
                          setGiSearch("");
                        }}
                        className="text-slate-400 hover:text-slate-700 bg-transparent border-none cursor-pointer p-0"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>

                  {!form.materialIssuing && giSearch.trim().length > 0 && (
                    <div className="mt-1 max-h-44 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-lg divide-y divide-slate-100">
                      {availableGiRecords
                        .filter((iss) => {
                          const s = giSearch.toLowerCase();
                          const noMatch = (iss.issueNo || "")
                            .toLowerCase()
                            .includes(s);
                          const soMatch = (iss.salesOrder?.orderRef || "")
                            .toLowerCase()
                            .includes(s);
                          const itemMatch = (iss.items || []).some((it) =>
                            (it.material?.materialName || "")
                              .toLowerCase()
                              .includes(s),
                          );
                          return noMatch || soMatch || itemMatch;
                        })
                        .map((iss) => {
                          const remQty = getGiRemainingQty(iss);
                          return (
                            <button
                              key={iss._id}
                              type="button"
                              onClick={() => {
                                setForm((prev) => ({
                                  ...prev,
                                  materialIssuing: iss._id,
                                }));
                                setGiSearch(
                                  `${iss.issueNo || `ISS-${iss._id.slice(-6).toUpperCase()}`} · Open Bal: ${remQty}`,
                                );
                              }}
                              className="w-full px-3 py-2 text-left text-xs hover:bg-emerald-50 flex items-center justify-between bg-transparent border-none cursor-pointer"
                            >
                              <span className="font-semibold text-slate-800">
                                {iss.issueNo ||
                                  `ISS-${iss._id.slice(-6).toUpperCase()}`}{" "}
                                {iss.salesOrder?.orderRef
                                  ? `· ${iss.salesOrder.orderRef}`
                                  : ""}
                              </span>
                              <span className="text-emerald-800 font-bold">
                                Bal: {remQty}
                              </span>
                            </button>
                          );
                        })}
                    </div>
                  )}
                </div>
              )}

              {isPrintOutputTx && (
                <div className="space-y-2 animate-in fade-in">
                  <label className="block text-[11px] text-slate-400 font-medium uppercase">
                    Search Completed Print Plans ({form.printPlanIds.length}{" "}
                    selected) *
                  </label>

                  <div className="relative">
                    <div className="flex items-center bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2">
                      <Search
                        size={14}
                        className="text-slate-400 mr-2 shrink-0"
                      />
                      <input
                        type="text"
                        placeholder="Search SO, style, or group..."
                        value={printPlanSearch}
                        onChange={(e) => setPrintPlanSearch(e.target.value)}
                        className="w-full bg-transparent text-xs focus:outline-none"
                      />
                    </div>

                    {printPlanSearch.trim().length > 0 && (
                      <div className="mt-1 max-h-44 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-lg divide-y divide-slate-100">
                        {completedPrintQueue
                          .filter((p) => !form.printPlanIds.includes(p.planId))
                          .filter((p) => {
                            const s = printPlanSearch.toLowerCase();
                            return (
                              (p.salesOrder?.orderRef || "")
                                .toLowerCase()
                                .includes(s) ||
                              (p.styleRef || "").toLowerCase().includes(s) ||
                              (p.group?.groupCode || "")
                                .toLowerCase()
                                .includes(s) ||
                              (p.group?.name || "").toLowerCase().includes(s)
                            );
                          })
                          .map((p) => (
                            <button
                              key={p.planId}
                              type="button"
                              onClick={() => {
                                togglePrintPlanSelection(p.planId);
                                setPrintPlanSearch("");
                              }}
                              className="w-full px-3 py-2 text-left text-xs hover:bg-emerald-50 flex items-center justify-between bg-transparent border-none cursor-pointer"
                            >
                              <span className="font-semibold text-slate-800">
                                {p.salesOrder?.orderRef || "SO"} ·{" "}
                                {p.styleRef || "Style"} (
                                {p.group?.groupCode || "GRP"})
                              </span>
                              <span className="text-emerald-800 font-bold">
                                Good: {p.goodQty}
                              </span>
                            </button>
                          ))}
                      </div>
                    )}
                  </div>

                  {form.printPlanIds.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {form.printPlanIds.map((id) => {
                        const p = completedPrintQueue.find(
                          (x) => x.planId === id,
                        );
                        return (
                          <span
                            key={id}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium"
                          >
                            {p
                              ? `${p.salesOrder?.orderRef || "SO"} (${p.goodQty})`
                              : id.slice(-6)}
                            <button
                              type="button"
                              onClick={() => togglePrintPlanSelection(id)}
                              className="bg-transparent border-none cursor-pointer text-emerald-800 p-0"
                            >
                              <X size={12} />
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="block text-[11px] text-slate-400 font-medium uppercase">
                    Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.grnDate}
                    onChange={(e) =>
                      setForm({ ...form, grnDate: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border rounded-lg text-sm h-10"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] text-slate-400 font-medium uppercase">
                    Invoice / Challan No *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="INV-001"
                    value={form.invoiceNo}
                    onChange={(e) =>
                      setForm({ ...form, invoiceNo: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border rounded-lg text-sm h-10"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] text-slate-400 font-medium uppercase">
                  Target Warehouse *
                </label>
                <select
                  required
                  value={form.globalWarehouse}
                  onChange={(e) =>
                    setForm({ ...form, globalWarehouse: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border rounded-lg text-sm h-10 font-bold text-emerald-950"
                >
                  <option value="">Select Target Warehouse</option>
                  {warehouses.map((w) => (
                    <option key={w._id} value={w._id}>
                      [{w.warehouseCode}] {w.warehouseName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] text-slate-400 font-medium uppercase">
                  Approval Workflow Template *
                </label>
                <select
                  required
                  value={form.workflowTemplate}
                  onChange={(e) =>
                    setForm({ ...form, workflowTemplate: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border rounded-lg text-sm h-10 font-bold text-emerald-950"
                >
                  <option value="">Select Sign-off Workflow Matrix</option>
                  {workflows.map((wf) => (
                    <option key={wf._id} value={wf._id}>
                      {getWorkflowLabel(wf)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex gap-3 pt-3">
                <button
                  type="button"
                  onClick={resetViews}
                  className="flex-1 py-2 bg-slate-100 rounded-lg text-slate-500 font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={initLoading}
                  className="flex-1 py-2 bg-emerald-900 hover:bg-emerald-800 text-white rounded-lg font-semibold flex items-center justify-center cursor-pointer"
                >
                  {initLoading ? (
                    <Loader2 className="animate-spin" size={16} />
                  ) : (
                    "Continue to Items"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isGridExpanded && (
        <div className="space-y-6" ref={dropdownContainerRef}>
          <div className="flex justify-between items-center">
            <button
              type="button"
              onClick={resetViews}
              className="inline-flex items-center gap-1.5 text-slate-500 hover:text-slate-800 font-medium text-xs bg-white border border-slate-200 px-3 py-1.5 rounded-lg cursor-pointer"
            >
              <ArrowLeft size={14} /> Back to Registry
            </button>
            <div className="text-xs font-semibold px-4 py-2 bg-white rounded-lg border flex gap-4 uppercase">
              <span>
                Status:{" "}
                <strong className="text-emerald-700">{activeStatus}</strong>
              </span>
              <span>
                Ref: <strong>{getReferenceLabel()}</strong>
              </span>
              <span>
                Invoice: <strong>{form.invoiceNo}</strong>
              </span>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-100 overflow-visible">
            <fieldset disabled={activeStatus !== "Draft"} className="w-full">
              <table className="w-full text-left text-sm border-collapse">
                <thead className="bg-slate-50 border-b text-[11px] text-slate-400 font-semibold uppercase">
                  <tr>
                    <th className="py-3 px-4">#</th>
                    <th className="py-3 px-4 w-1/3">Item</th>
                    <th className="py-3 px-4 w-1/4">Color</th>
                    <th className="py-3 px-4 text-center">UOM</th>
                    <th className="py-3 px-4 text-right">Qty</th>
                    <th className="py-3 px-4 text-right">Unit Cost</th>
                    <th className="py-3 px-4 text-right">Total</th>
                    {activeStatus === "Draft" && (
                      <th className="py-3 px-4 w-12 text-center"></th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y font-medium text-slate-700">
                  {items.map((row, index) => {
                    const filteredColors = getFilteredColorsForMaterial(
                      row.material,
                    );
                    const hasMappedColors = materialHasMappedColors(row.material);
                    const matchedItems = searchableItems.filter(
                      (m) =>
                        !row.searchQuery?.trim() ||
                        (m.itemName || "")
                          .toLowerCase()
                          .includes(row.searchQuery.toLowerCase()) ||
                        (m.itemCode || "")
                          .toLowerCase()
                          .includes(row.searchQuery.toLowerCase()),
                    );

                    return (
                      <tr key={index}>
                        <td className="py-2.5 px-4 text-xs text-slate-400">
                          {index + 1}
                        </td>
                        <td className="py-2.5 px-4 relative">
                          <input
                            type="text"
                            disabled={isPoAttached}
                            value={row.searchQuery || ""}
                            onFocus={() =>
                              !isPoAttached && setOpenDropdownRow(index)
                            }
                            onChange={(e) => {
                              const updated = [...items];
                              updated[index].searchQuery = e.target.value;
                              updated[index].material = "";
                              setItems(updated);
                              setOpenDropdownRow(index);
                            }}
                            placeholder="Search item..."
                            className="w-full px-2 py-1.5 bg-slate-50 border rounded text-xs"
                          />
                          {!isPoAttached &&
                            openDropdownRow === index &&
                            matchedItems.length > 0 && (
                              <div className="absolute z-50 left-4 right-4 mt-1 bg-white border rounded-lg shadow-xl max-h-48 overflow-y-auto">
                                {matchedItems.map((m) => (
                                  <div
                                    key={m._id}
                                    onMouseDown={(e) => {
                                      e.preventDefault();
                                      handleItemSelect(index, m);
                                    }}
                                    className="px-3 py-2 text-xs hover:bg-emerald-50 cursor-pointer"
                                  >
                                    [{m.itemCode}] {m.itemName}
                                  </div>
                                ))}
                              </div>
                            )}
                        </td>
                        <td className="py-2.5 px-4">
                          <select
                            disabled={!hasMappedColors}
                            value={row.color?._id || row.color}
                            onChange={(e) =>
                              handleItemRowChange(
                                index,
                                "color",
                                e.target.value,
                              )
                            }
                            className="w-full px-2 py-1.5 bg-slate-50 border rounded text-xs font-semibold disabled:opacity-60"
                          >
                            <option value="">
                              {hasMappedColors
                                ? "Select Shade / Color"
                                : "No Color Mapped"}
                            </option>
                            {filteredColors.map((c) => (
                              <option key={c._id} value={c._id}>
                                {c.colorName || c.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 px-4 text-center text-xs">
                          {row.uom}
                        </td>
                        <td className="py-2.5 px-4">
                          <input
                            type="number"
                            value={row.receivedQty || ""}
                            onChange={(e) =>
                              handleItemRowChange(
                                index,
                                "receivedQty",
                                e.target.value,
                              )
                            }
                            className="w-full px-2 py-1.5 bg-slate-50 border rounded text-right text-xs font-bold"
                          />
                        </td>
                        <td className="py-2.5 px-4">
                          <input
                            type="number"
                            value={row.unitPrice || ""}
                            onChange={(e) =>
                              handleItemRowChange(
                                index,
                                "unitPrice",
                                e.target.value,
                              )
                            }
                            className="w-full px-2 py-1.5 bg-slate-50 border rounded text-right text-xs"
                          />
                        </td>
                        <td className="py-2.5 px-4 text-right font-bold text-xs">
                          {(row.totalPrice || 0).toLocaleString()}
                        </td>
                        {activeStatus === "Draft" && (
                          <td className="py-2.5 px-4 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveItemRow(index)}
                              title="Remove item line"
                              className="p-1 text-slate-400 hover:text-rose-600 bg-transparent border-none cursor-pointer"
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </fieldset>

            <div className="p-4 bg-slate-50 flex justify-between items-center border-t">
              <div className="font-bold text-emerald-950">
                Grand Total: LKR {grandTotal.toLocaleString()}
              </div>

              <div className="flex gap-2">
                {activeStatus === "Draft" && (
                  <>
                    {form.purchaseOrder && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleReloadPoBalance}
                        className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-semibold rounded-lg text-xs inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw size={13} /> Reload PO Balance
                      </button>
                    )}
                    {grnId && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleDeleteDraft(grnId)}
                        className="px-4 py-2 bg-rose-50 text-rose-700 border border-rose-200 font-semibold rounded-lg text-xs inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 size={14} /> Delete Draft
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handlePostGRN("Draft")}
                      className="px-4 py-2 bg-slate-200 text-slate-700 font-semibold rounded-lg text-xs cursor-pointer"
                    >
                      Save Draft
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handlePostGRN("Pending Approval")}
                      className="px-5 py-2 bg-emerald-900 hover:bg-emerald-800 text-white font-semibold rounded-lg text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Send size={14} /> Submit for Approval
                    </button>
                  </>
                )}

                {activeStatus === "Pending Approval" &&
                  (isAdmin ? (
                    <>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleApprovalAction("reject")}
                        className="px-4 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-semibold rounded-lg text-xs inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw size={14} /> Reject to Draft
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleApprovalAction("approve")}
                        className="px-5 py-2 bg-emerald-900 hover:bg-emerald-800 text-white font-semibold rounded-lg text-xs inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Check size={14} /> Approve & Complete GRN
                      </button>
                    </>
                  ) : (
                    <span className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-3 py-2 rounded-lg">
                      Waiting for Manager Approval (Notifications Inbox)
                    </span>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {isPrintView && (
        <div className="space-y-6">
          <div className="flex justify-between items-center print:hidden">
            <button
              onClick={resetViews}
              className="inline-flex items-center gap-1.5 text-slate-500 bg-white border border-slate-200 px-3 py-1.5 rounded-lg text-xs cursor-pointer"
            >
              <ArrowLeft size={14} /> Back to Registry
            </button>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 text-white bg-slate-900 px-4 py-2 rounded-lg text-xs cursor-pointer"
            >
              <Printer size={14} /> Print GRN Statement
            </button>
          </div>

          <div className="po-print-overlay bg-white rounded-xl p-8 border max-w-4xl mx-auto space-y-6 print:border-none print:rounded-none print:shadow-none print:max-w-none">
            <PrintDocHeader
              docType={
                isInvoiceReturnTx || isGiReturnTx ? "SUPPLIER_RETURN" : "GRN"
              }
              docNo={
                grnList.find((g) => String(g._id) === String(grnId))?.grnNo ||
                ""
              }
              date={form.grnDate}
              refLabel="REF"
              refValue={getReferenceLabel()}
              extraMeta={
                form.invoiceNo
                  ? [{ label: "INVOICE NO", value: form.invoiceNo }]
                  : []
              }
              statusBadge={activeStatus}
            />

            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b-2 bg-slate-50 uppercase">
                  <th className="p-2.5">#</th>
                  <th className="p-2.5">Item</th>
                  <th className="p-2.5">Color</th>
                  <th className="p-2.5 text-center">UOM</th>
                  <th className="p-2.5 text-right">Qty</th>
                  <th className="p-2.5 text-right">Unit Price</th>
                  <th className="p-2.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {items.map((row, i) => (
                  <tr key={i}>
                    <td className="p-2.5">{i + 1}</td>
                    <td className="p-2.5 font-semibold">{row.searchQuery}</td>
                    <td className="p-2.5">
                      {colors.find(
                        (c) => c._id === (row.color?._id || row.color),
                      )?.colorName || "Default"}
                    </td>
                    <td className="p-2.5 text-center">{row.uom}</td>
                    <td className="p-2.5 text-right font-bold">
                      {row.receivedQty}
                    </td>
                    <td className="p-2.5 text-right">
                      {Number(row.unitPrice || 0).toFixed(2)}
                    </td>
                    <td className="p-2.5 text-right font-bold">
                      {Number(row.totalPrice || 0).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="border-t-2 pt-4 flex justify-end font-bold">
              GRAND TOTAL: LKR {grandTotal.toLocaleString()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default GRNRegister;