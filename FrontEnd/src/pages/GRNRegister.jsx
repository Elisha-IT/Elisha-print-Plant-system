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
} from "lucide-react";
import API from "../api/axiosInstance";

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
  const [completedPrintQueue, setCompletedPrintQueue] = useState([]);
  const [printPlanSearch, setPrintPlanSearch] = useState("");
  const [loading, setLoading] = useState(true);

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
    printPlanIds: [],
    supplier: "",
    invoiceNo: "",
    vehicleNo: "",
    remarks: "",
    globalWarehouse: "",
  });

  const [items, setItems] = useState([]);
  const currentUsername = localStorage.getItem("username") || "DILUM";

  const isObjectId = (val) =>
    typeof val === "string" && /^[a-f\d]{24}$/i.test(val);

  const resolveUomLabel = (uomVal, uoms = uomList) => {
    if (!uomVal) return "Pcs";
    if (typeof uomVal === "object") {
      return uomVal.abbreviation || uomVal.uomCode || uomVal.name || "Pcs";
    }
    if (isObjectId(uomVal)) {
      const matched = uoms.find((u) => String(u._id) === String(uomVal));
      return (
        matched?.abbreviation ||
        matched?.uomCode ||
        matched?.name ||
        "Pcs"
      );
    }
    return uomVal;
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

      const txData = txRes.data;
      const parsedTxTypes = Array.isArray(txData) ? txData : txData?.data || [];

      const issData = issRes.data;
      const parsedIssuing = Array.isArray(issData)
        ? issData
        : issData?.data || issData?.issuingRecords || [];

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

  const getGrnRowReference = (g) => {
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
    if (g.supplier?.supplierName) return g.supplier.supplierName;
    const poId = g.purchaseOrder?._id || g.purchaseOrder;
    if (poId) {
      const matchedPo = approvedPOs.find((p) => String(p._id) === String(poId));
      if (g.purchaseOrder?.supplierName) return g.purchaseOrder.supplierName;
      if (matchedPo?.supplierName) return matchedPo.supplierName;
      return "PO Supplier";
    }
    return "Print Output / Direct";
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
      const gPoId = String(g.purchaseOrder?._id || g.purchaseOrder || "");
      if (gPoId !== String(poId)) continue;

      for (const gi of g.items || []) {
        const matKey = String(gi.material?._id || gi.material || "");
        const colKey = String(gi.color?._id || gi.color || "");
        const mapKey = `${matKey}__${colKey}`;
        receivedMap.set(
          mapKey,
          (receivedMap.get(mapKey) || 0) + Number(gi.receivedQty || 0),
        );
      }
    }

    return poObj.items
      .map((pi) => {
        const matId = String(pi.material?._id || pi.material || "");
        const colId = String(pi.color?._id || pi.color || "");
        const orderedQty = Number(pi.orderedQty || pi.quantity || 0);

        const exactKey = `${matId}__${colId}`;
        const matOnlyReceived = Array.from(receivedMap.entries())
          .filter(([k]) => k.startsWith(`${matId}__`))
          .reduce((sum, [, val]) => sum + val, 0);

        const alreadyReceived = receivedMap.has(exactKey)
          ? receivedMap.get(exactKey)
          : colId
            ? 0
            : matOnlyReceived;

        const remainingQty = Math.max(0, orderedQty - alreadyReceived);
        if (remainingQty <= 0) return null;

        const matchedObj = searchableItems.find(
          (m) => String(m._id) === matId,
        );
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
            : pi.materialName || pi.itemCode || "",
        };
      })
      .filter(Boolean);
  };

  const getReferenceLabel = () => {
    if (form.purchaseOrder) {
      const po = approvedPOs.find(
        (p) => String(p._id) === String(form.purchaseOrder),
      );
      return `PO: ${po?.poNo || String(form.purchaseOrder).slice(-6).toUpperCase()}`;
    }
    if (isPrintOutputTx && form.printPlanIds.length > 0) {
      const labels = form.printPlanIds.map((id) => {
        const p = completedPrintQueue.find((x) => x.planId === id);
        return p?.salesOrder?.orderRef || p?.styleRef || String(id).slice(-6);
      });
      return `PRINT REF: ${labels.join(", ")}`;
    }
    if (form.materialIssuing) {
      const iss = issuingList.find(
        (i) => String(i._id) === String(form.materialIssuing),
      );
      return `ISS: ${iss?.issueNo || String(form.materialIssuing).slice(-6).toUpperCase()}`;
    }
    return "DIRECT";
  };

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

  const handleRowClick = (grn) => {
    setGrnId(grn._id);
    setActiveStatus(grn.status || "Draft");
    setActiveCreatedBy(grn.createdBy || currentUsername);

    const warehouseId =
      grn.items?.[0]?.storeLocation?._id || grn.items?.[0]?.storeLocation || "";
    const poId = grn.purchaseOrder?._id || grn.purchaseOrder || "";

    setForm({
      grnDate: grn.grnDate,
      grnType: grn.grnType?._id || grn.grnType || "",
      purchaseOrder: poId,
      materialIssuing: grn.materialIssuing?._id || grn.materialIssuing || "",
      printPlanIds: grn.sourcePlanIds || [],
      supplier: grn.supplier?._id || grn.supplier || "",
      invoiceNo: grn.invoiceNo,
      vehicleNo: grn.vehicleNo,
      remarks: grn.remarks,
      globalWarehouse: warehouseId,
    });

    if (grn.status !== "Completed" && poId) {
      const balanceLines = buildPoBalanceLines(poId, warehouseId, grn._id);
      if (balanceLines.length > 0) {
        setItems(balanceLines);
      } else {
        setItems([]);
      }
    } else if (grn.items && grn.items.length > 0) {
      setItems(
        grn.items.map((item) => {
          const matId = item.material?._id || item.material;
          const matchedObj = searchableItems.find((m) => m._id === matId);
          const itemNameStr = matchedObj
            ? `[${matchedObj.itemCode}] ${matchedObj.itemName}`
            : "";

          return {
            ...item,
            material: matId,
            color: item.color?._id || item.color || "",
            uom: resolveUomLabel(item.uom || matchedObj?.uom),
            storeLocation:
              item.storeLocation?._id || item.storeLocation || warehouseId,
            searchQuery: itemNameStr,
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

  const handleProceedToMaterialGrid = async (e) => {
    e.preventDefault();
    if (!form.globalWarehouse || !form.grnType) {
      alert(
        "Please select both Target Warehouse and Transaction Type before proceeding.",
      );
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
      };

      const res = await API.post("/grn/save", initialPayload);
      if (res.data && res.data._id) setGrnId(res.data._id);

      let initialLines = [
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

      if (form.purchaseOrder) {
        const balanceLines = buildPoBalanceLines(
          form.purchaseOrder,
          form.globalWarehouse,
        );
        initialLines =
          balanceLines.length > 0
            ? balanceLines
            : [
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

          const colorId =
            matchedSoItem?.color?._id ||
            matchedSoItem?.color ||
            p.colorId ||
            "";

          const qty = Number(p.goodQty || 0);
          const price = Number(
            matchedFg?.unitPrice || matchedSoItem?.unitPrice || 0,
          );

          const fallbackLabel =
            matchedSoItem?.itemName ||
            matchedSoItem?.itemCode ||
            p.styleRef ||
            "";

          return {
            material: matchedFg?._id || "",
            color: colorId,
            uom: resolveUomLabel(matchedFg?.uom || matchedSoItem?.uom),
            receivedQty: qty,
            unitPrice: price,
            totalPrice: qty * price,
            storeLocation: form.globalWarehouse,
            searchQuery: matchedFg
              ? `[${matchedFg.itemCode}] ${matchedFg.itemName}`
              : fallbackLabel,
            sourcePlanId: p.planId,
          };
        });
      }

      setActiveStatus("Draft");
      setActiveCreatedBy(currentUsername);
      setIsModalOpen(false);
      setIsListView(false);
      setIsGridExpanded(true);
      setItems(initialLines);
    } catch (err) {
      alert("Failed to initialize GRN profile header.");
    } finally {
      setInitLoading(false);
    }
  };

  const handleItemSelect = (index, selectedItem) => {
    if (activeStatus === "Completed") return;
    const updatedItems = [...items];

    const existingQty = Number(updatedItems[index].receivedQty || 0);
    const price = Number(selectedItem.unitPrice || 0);

    updatedItems[index].material = selectedItem._id;
    updatedItems[index].color = "";
    updatedItems[index].uom = resolveUomLabel(selectedItem.uom);
    updatedItems[index].unitPrice = price;
    updatedItems[index].receivedQty = existingQty;
    updatedItems[index].totalPrice = existingQty * price;
    updatedItems[index].searchQuery = `[${selectedItem.itemCode}] ${selectedItem.itemName}`;

    setItems(updatedItems);
    setOpenDropdownRow(null);
  };

  const handleItemRowChange = (index, field, value) => {
    if (activeStatus === "Completed") return;
    const updatedItems = [...items];
    updatedItems[index][field] = value;

    const qty = Number(updatedItems[index].receivedQty || 0);
    const price = Number(updatedItems[index].unitPrice || 0);
    updatedItems[index].totalPrice = qty * price;
    setItems(updatedItems);
  };

  const getFilteredColorsForMaterial = (materialId) => {
    if (!materialId) return [];
    const selectedMat = searchableItems.find((m) => m._id === materialId);

    if (selectedMat && selectedMat.colors && selectedMat.colors.length > 0) {
      return colors.filter((c) =>
        selectedMat.colors.some((matColor) => {
          const matColorId = matColor._id || matColor;
          return String(matColorId) === String(c._id);
        }),
      );
    }
    return colors;
  };

  const handleRemoveRow = (index) => {
    if (items.length > 1) {
      setItems(items.filter((_, i) => i !== index));
    }
  };

  const grandTotal = items.reduce(
    (sum, item) => sum + (item.totalPrice || 0),
    0,
  );

  const handlePostGRN = async (targetStatus) => {
    const validItems = items.filter(
      (i) => (i.material?._id || i.material) !== "",
    );

    if (validItems.length === 0 && targetStatus !== "Draft") {
      alert("Please add at least one valid Item before final submission.");
      return;
    }

    if (targetStatus === "Completed") {
      if (!form.globalWarehouse) {
        alert(
          "Store location / Target Warehouse is required before completing GRN.",
        );
        return;
      }

      const missingColorIdx = validItems.findIndex(
        (i) => !(i.color?._id || i.color),
      );
      if (missingColorIdx !== -1) {
        alert(
          `Please select a Color / Shade for row ${missingColorIdx + 1} (${
            validItems[missingColorIdx].searchQuery || "Item"
          }) before completing the GRN.`,
        );
        return;
      }
    }

    const formattedItems = validItems.map((item) => {
      const targetWh = item.storeLocation || form.globalWarehouse;
      return {
        material: item.material?._id || item.material,
        color: item.color?._id || item.color || null,
        uom: item.uom || "Pcs",
        receivedQty: Number(item.receivedQty || 0),
        unitPrice: Number(item.unitPrice || 0),
        totalPrice: Number(item.totalPrice || 0),
        storeLocation: targetWh,
        sourcePlanId: item.sourcePlanId || null,
      };
    });

    try {
      setSubmitting(true);
      const payload = {
        grnId,
        grnDate: form.grnDate,
        grnType: form.grnType,
        purchaseOrder: form.purchaseOrder || null,
        materialIssuing: form.materialIssuing || null,
        sourcePlanIds: isPrintOutputTx ? form.printPlanIds : [],
        supplier: isPrintOutputTx ? null : form.supplier || null,
        invoiceNo: form.invoiceNo,
        vehicleNo: form.vehicleNo,
        remarks: form.remarks,
        globalWarehouse: form.globalWarehouse,
        items: formattedItems,
        grandTotal: Number(grandTotal),
        status: targetStatus,
        createdBy: activeCreatedBy || currentUsername,
      };

      await API.post("/grn/save", payload);
      alert(`GRN Transaction successfully processed as ${targetStatus}!`);
      resetViews();
    } catch (err) {
      console.error(err);
      alert(
        err.response?.data?.message ||
          "Error processing GRN data validation mapping.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleBackWithDraftSave = async () => {
    if (activeStatus === "Draft") {
      await handlePostGRN("Draft");
    } else {
      resetViews();
    }
  };

  const handleDeleteDraft = async (targetId, grnNo = "") => {
    if (!targetId) return;
    if (
      !window.confirm(
        `Delete draft GRN ${grnNo ? `(${grnNo})` : ""}? This action cannot be undone.`,
      )
    ) {
      return;
    }

    try {
      setSubmitting(true);
      await API.delete(`/grn/${targetId}`);
      alert("Draft GRN deleted successfully!");
      resetViews();
    } catch (err) {
      console.error(err);
      alert(err.response?.data?.message || "Failed to delete draft GRN.");
    } finally {
      setSubmitting(false);
    }
  };

  const resetViews = () => {
    setGrnId(null);
    setActiveCreatedBy("");
    setPrintPlanSearch("");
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
      printPlanIds: [],
      supplier: "",
      invoiceNo: "",
      vehicleNo: "",
      remarks: "",
      globalWarehouse: "",
    });
    setItems([]);
    loadGRNData();
  };

  const getStatusColor = (status) => {
    if (status === "Completed")
      return "bg-emerald-50 border-emerald-200 text-emerald-700 font-bold";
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
              Received Note (GRN)
            </h2>
            <p className="text-slate-400 text-xs mt-0.5">
              Manage external logistics receipts, inventory storage nodes and
              live stock adjustments.
            </p>
          </div>
          <button
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-emerald-900 hover:bg-emerald-800 rounded-lg shadow-xs gap-2 transition-all cursor-pointer"
          >
            <Plus size={16} /> Process Material GRN
          </button>
        </div>
      )}

      {isListView && (
        <div className="bg-white rounded-xl border border-slate-100 overflow-hidden">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-slate-400 font-semibold uppercase tracking-wider text-[11px]">
                <th className="py-4 px-6">GRN NO</th>
                <th className="py-4 px-6">TYPE</th>
                <th className="py-4 px-6">PO / REF</th>
                <th className="py-4 px-6">RECEIPT DATE</th>
                <th className="py-4 px-6">SUPPLIER DISPATCHER</th>
                <th className="py-4 px-6">INVOICE / DC NO</th>
                <th className="py-4 px-6">TOTAL VALUE</th>
                <th className="py-4 px-6">STATUS</th>
                <th className="py-4 px-6">STORED BY</th>
                <th className="py-4 px-6 text-center">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {grnList.map((g) => (
                <tr
                  key={g._id}
                  onClick={() => handleRowClick(g)}
                  className="hover:bg-slate-50 cursor-pointer transition-colors"
                >
                  <td className="py-4 px-6 font-bold text-emerald-950">
                    {g.grnNo}
                  </td>
                  <td className="py-4 px-6 font-semibold text-emerald-800">
                    {g.grnType?.typeName || "General"}
                  </td>
                  <td className="py-4 px-6 font-mono text-xs text-slate-700">
                    {getGrnRowReference(g)}
                  </td>
                  <td className="py-4 px-6 text-slate-500">{g.grnDate}</td>
                  <td className="py-4 px-6 text-slate-800">
                    {getGrnRowSupplier(g)}
                  </td>
                  <td className="py-4 px-6 text-slate-600 font-semibold">
                    {g.invoiceNo}
                  </td>
                  <td className="py-4 px-6 font-bold text-slate-800">
                    LKR {g.grandTotal?.toLocaleString()}
                  </td>
                  <td className="py-4 px-6">
                    <span
                      className={`px-2 py-0.5 border rounded text-xs uppercase ${getStatusColor(g.status)}`}
                    >
                      {g.status || "Draft"}
                    </span>
                  </td>
                  <td className="py-4 px-6 text-slate-400 uppercase text-xs">
                    {g.createdBy}
                  </td>
                  <td
                    className="py-4 px-6 text-center"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {g.status !== "Completed" ? (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleDeleteDraft(g._id, g.grnNo)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold cursor-pointer disabled:opacity-60"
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
          <div className="bg-white w-full max-w-lg rounded-xl flex flex-col shadow-2xl border border-slate-100 animate-in zoom-in-95 duration-200 max-h-[90vh]">
            <div className="p-4 border-b flex justify-between items-center border-slate-100">
              <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                <ClipboardCheck size={18} className="text-emerald-800" />{" "}
                Initialize Inbound GRN
              </h3>
              <button
                onClick={resetViews}
                className="text-slate-400 hover:text-slate-600 font-bold cursor-pointer"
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
                    setForm({
                      ...form,
                      grnType: e.target.value,
                      purchaseOrder: "",
                      materialIssuing: "",
                      printPlanIds: [],
                    });
                  }}
                  className="w-full px-3 py-2 bg-slate-50 border rounded-lg text-sm h-10 focus:outline-none font-bold text-emerald-950"
                >
                  <option value="">Select Transaction Type</option>
                  {Array.isArray(transactionTypes) &&
                    transactionTypes.map((t) => (
                      <option key={t._id} value={t._id}>
                        {t.typeName || t.name} ({t.code || t.typeCode})
                      </option>
                    ))}
                </select>
              </div>

              {(() => {
                const code = selectedTx
                  ? (selectedTx.code || selectedTx.typeCode || "").toUpperCase()
                  : "";
                const srcType = selectedTx ? selectedTx.sourceType : "";
                const reqIssuing = selectedTx
                  ? selectedTx.requiresIssuing
                  : false;

                return (
                  <>
                    {(code === "POP" ||
                      code === "GRN-PO" ||
                      srcType === "with_po" ||
                      selectedTx?.requiresPO === true) && (
                      <div className="space-y-1 animate-in fade-in">
                        <label className="block text-[11px] text-slate-400 font-medium uppercase">
                          Select Purchase Order (PO) *
                        </label>
                        <select
                          required
                          value={form.purchaseOrder}
                          onChange={(e) => {
                            const poId = e.target.value;
                            const matchedPO = approvedPOs.find(
                              (p) => p._id === poId,
                            );
                            setForm({
                              ...form,
                              purchaseOrder: poId,
                              supplier: matchedPO?.supplier || "",
                            });
                          }}
                          className="w-full px-3 py-2 bg-slate-50 border rounded-lg text-sm h-10 focus:outline-none font-bold text-slate-800"
                        >
                          <option value="">Choose Approved PO</option>
                          {approvedPOs.map((po) => (
                            <option key={po._id} value={po._id}>
                              PO Ref:{" "}
                              {po.poNo || po._id.slice(-6).toUpperCase()}{" "}
                              (Items: {po.items?.length || 0})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {(code === "RET" ||
                      code === "GRN-ISS" ||
                      srcType === "with_issuing" ||
                      reqIssuing === true) && (
                      <div className="space-y-1 animate-in fade-in">
                        <label className="block text-[11px] text-slate-400 font-medium uppercase">
                          Select Material Issuing Record *
                        </label>
                        <select
                          required
                          value={form.materialIssuing}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              materialIssuing: e.target.value,
                            })
                          }
                          className="w-full px-3 py-2 bg-slate-50 border rounded-lg text-sm h-10 focus:outline-none font-bold text-slate-800"
                        >
                          <option value="">Choose Issuing Reference</option>
                          {Array.isArray(issuingList) &&
                            issuingList.map((iss) => (
                              <option key={iss._id} value={iss._id}>
                                Issue Ref:{" "}
                                {iss.issueNo || iss._id.slice(-6).toUpperCase()}{" "}
                                (Items: {iss.items?.length || 0})
                              </option>
                            ))}
                        </select>
                      </div>
                    )}

                    {isPrintOutputTx && (
                      <div className="space-y-2 animate-in fade-in">
                        <label className="block text-[11px] text-slate-400 font-medium uppercase">
                          Search Completed Print Plans (
                          {form.printPlanIds.length} selected) *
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
                              onChange={(e) =>
                                setPrintPlanSearch(e.target.value)
                              }
                              className="w-full bg-transparent text-xs focus:outline-none"
                            />
                          </div>

                          {printPlanSearch.trim().length > 0 && (
                            <div className="mt-1 max-h-44 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-lg divide-y divide-slate-100">
                              {completedPrintQueue
                                .filter(
                                  (p) => !form.printPlanIds.includes(p.planId),
                                )
                                .filter((p) => {
                                  const s = printPlanSearch.toLowerCase();
                                  return (
                                    (p.salesOrder?.orderRef || "")
                                      .toLowerCase()
                                      .includes(s) ||
                                    (p.styleRef || "")
                                      .toLowerCase()
                                      .includes(s) ||
                                    (p.group?.groupCode || "")
                                      .toLowerCase()
                                      .includes(s) ||
                                    (p.group?.name || "")
                                      .toLowerCase()
                                      .includes(s)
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
                  </>
                );
              })()}

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="block text-[11px] text-slate-400 font-medium uppercase">
                    GRN Arrival Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.grnDate}
                    onChange={(e) =>
                      setForm({ ...form, grnDate: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border rounded-lg text-sm h-10 focus:outline-none"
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
                    className="w-full px-3 py-2 bg-slate-50 border rounded-lg text-sm h-10 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                {!isPrintOutputTx &&
                  (selectedTx
                    ? selectedTx.requiresSupplier === true ||
                      selectedTx.requiresSupplier === undefined
                    : true) && (
                    <div className="space-y-1">
                      <label className="block text-[11px] text-slate-400 font-medium uppercase">
                        Select Supplier
                      </label>
                      <select
                        value={form.supplier}
                        onChange={(e) =>
                          setForm({ ...form, supplier: e.target.value })
                        }
                        className="w-full px-3 py-2 bg-slate-50 border rounded-lg text-sm h-10 focus:outline-none"
                      >
                        <option value="">Choose Supplier (Optional)</option>
                        {suppliers.map((s) => (
                          <option key={s._id} value={s._id}>
                            {s.supplierName}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                <div
                  className={`space-y-1 ${isPrintOutputTx ? "col-span-2" : ""}`}
                >
                  <label className="block text-[11px] text-slate-400 font-medium uppercase">
                    Target Warehouse *
                  </label>
                  <select
                    required
                    value={form.globalWarehouse}
                    onChange={(e) =>
                      setForm({ ...form, globalWarehouse: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border rounded-lg text-sm h-10 focus:outline-none font-bold text-emerald-950"
                  >
                    <option value="">Select Target Depot</option>
                    {warehouses.map((w) => (
                      <option key={w._id} value={w._id}>
                        [{w.warehouseCode}] {w.warehouseName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] text-slate-400 font-medium uppercase">
                  Vehicle Number
                </label>
                <input
                  type="text"
                  placeholder="WP WP-4530"
                  value={form.vehicleNo}
                  onChange={(e) =>
                    setForm({ ...form, vehicleNo: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border rounded-lg text-sm h-10 focus:outline-none uppercase font-semibold"
                />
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
                    "Initialize Material Input"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isGridExpanded && (
        <div className="space-y-6" ref={dropdownContainerRef}>
          <div className="flex justify-between items-center flex-wrap gap-3">
            <button
              type="button"
              onClick={handleBackWithDraftSave}
              className="inline-flex items-center gap-1.5 text-slate-500 hover:text-slate-800 font-medium text-xs bg-white border border-slate-200 px-3 py-1.5 rounded-lg cursor-pointer"
            >
              ← Back to Registry {activeStatus === "Draft" && "(Saves Draft)"}
            </button>
            <div className="text-xs font-semibold px-4 py-2 bg-white rounded-lg border flex flex-wrap gap-4 uppercase">
              <span>
                Status:{" "}
                <strong className="text-emerald-700">{activeStatus}</strong>
              </span>
              <span>
                Ref:{" "}
                <strong className="text-emerald-950">{getReferenceLabel()}</strong>
              </span>
              <span>
                Invoice:{" "}
                <strong className="text-slate-900">{form.invoiceNo}</strong>
              </span>
            </div>
          </div>

          <div className="bg-white rounded-xl border overflow-visible shadow-xs border-slate-100">
            <fieldset
              disabled={activeStatus === "Completed"}
              className="w-full"
            >
              <table className="w-full text-left text-sm border-collapse">
                <thead className="bg-slate-50 border-b text-[11px] text-slate-400 font-semibold uppercase border-slate-100">
                  <tr>
                    <th className="py-3 px-4 w-5 text-center">#</th>
                    <th className="py-3 px-4 w-1/3">
                      Material / Finished Good Item (Searchable)
                    </th>
                    <th className="py-3 px-4 w-1/4">Color master *</th>
                    <th className="py-3 px-4 w-20 text-center">UOM</th>
                    <th className="py-3 px-4 w-24 text-right">Received Qty</th>
                    <th className="py-3 px-4 w-24 text-right">Unit Cost</th>
                    <th className="py-3 px-4 w-28 text-right">Total</th>
                    {activeStatus === "Draft" && !isPoAttached && (
                      <th className="py-3 px-4 w-10 text-center"></th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y font-medium text-slate-700 border-slate-100">
                  {items.map((row, index) => {
                    const filteredColors = getFilteredColorsForMaterial(
                      row.material,
                    );
                    const currentSearch = row.searchQuery || "";
                    const missingColor =
                      Boolean(row.material) && !(row.color?._id || row.color);

                    const matchedItems = searchableItems.filter(
                      (m) =>
                        !currentSearch.trim() ||
                        (m.itemName || "")
                          .toLowerCase()
                          .includes(currentSearch.toLowerCase()) ||
                        (m.itemCode || "")
                          .toLowerCase()
                          .includes(currentSearch.toLowerCase()),
                    );

                    return (
                      <tr key={index}>
                        <td className="py-2.5 px-4 text-center text-slate-400 text-xs">
                          {index + 1}
                        </td>
                        <td className="py-2.5 px-4 relative overflow-visible">
                          <div className="relative overflow-visible">
                            <div className="flex items-center bg-slate-50 border rounded-lg px-2 py-1.5">
                              <Search
                                size={14}
                                className="text-slate-400 mr-2 shrink-0"
                              />
                              <input
                                type="text"
                                disabled={isPoAttached}
                                placeholder="Click or type item code / name..."
                                value={row.searchQuery || ""}
                                onFocus={() => {
                                  if (!isPoAttached) setOpenDropdownRow(index);
                                }}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  const updated = [...items];
                                  updated[index].searchQuery = val;
                                  updated[index].material = "";
                                  setItems(updated);
                                  setOpenDropdownRow(index);
                                }}
                                className="w-full bg-transparent text-xs focus:outline-none disabled:cursor-not-allowed"
                              />
                            </div>

                            {!isPoAttached &&
                              openDropdownRow === index &&
                              matchedItems.length > 0 && (
                                <div className="absolute z-50 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-2xl max-h-56 overflow-y-auto">
                                  {matchedItems.map((m) => (
                                    <div
                                      key={m._id}
                                      onMouseDown={(e) => {
                                        e.preventDefault();
                                        handleItemSelect(index, m);
                                      }}
                                      className="px-3 py-2.5 text-xs hover:bg-emerald-50 cursor-pointer flex justify-between items-center border-b border-slate-50 last:border-none"
                                    >
                                      <span className="font-semibold text-slate-800">
                                        [{m.itemCode}] {m.itemName}
                                      </span>
                                      <span className="text-[10px] text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded">
                                        {m.itemType}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                          </div>
                        </td>

                        <td className="py-2.5 px-4">
                          <select
                            required
                            value={row.color?._id || row.color}
                            onChange={(e) =>
                              handleItemRowChange(
                                index,
                                "color",
                                e.target.value,
                              )
                            }
                            disabled={!row.material}
                            className={`w-full px-2 py-1.5 bg-slate-50 border rounded-lg text-xs focus:outline-none font-semibold text-emerald-950 disabled:opacity-50 ${
                              missingColor
                                ? "border-rose-400 ring-1 ring-rose-300"
                                : "border-slate-200"
                            }`}
                          >
                            <option value="">
                              {row.material
                                ? "Select Shade / Color"
                                : "Choose Item First"}
                            </option>
                            {filteredColors.map((c) => {
                              const finalColorName =
                                c.colorName ||
                                c.name ||
                                c.nameS ||
                                "Color Active";
                              const finalColorCode =
                                c.colorCode || c.code || "N/A";
                              return (
                                <option key={c._id} value={c._id}>
                                  {finalColorName} ({finalColorCode})
                                </option>
                              );
                            })}
                          </select>
                        </td>

                        <td className="py-2.5 px-4 text-center text-xs text-slate-400 uppercase">
                          {row.uom}
                        </td>
                        <td className="py-2.5 px-4">
                          <input
                            type="number"
                            required
                            value={row.receivedQty || ""}
                            onChange={(e) =>
                              handleItemRowChange(
                                index,
                                "receivedQty",
                                e.target.value,
                              )
                            }
                            placeholder="0"
                            className="w-full px-2 py-1.5 bg-slate-50 border rounded-lg text-right text-xs focus:outline-none font-bold"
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
                            placeholder="0.00"
                            className="w-full px-2 py-1.5 bg-slate-50 border rounded-lg text-right text-xs focus:outline-none"
                          />
                        </td>
                        <td className="py-2.5 px-4 text-right text-slate-900 font-bold text-xs">
                          {(row.totalPrice || 0).toLocaleString()}
                        </td>
                        {activeStatus === "Draft" && !isPoAttached && (
                          <td className="py-2.5 px-4 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveRow(index)}
                              className="text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <X size={14} />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {activeStatus === "Draft" && !isPoAttached && (
                <div className="p-3 bg-slate-50/50 border-b">
                  <button
                    type="button"
                    onClick={() =>
                      setItems([
                        ...items,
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
                      ])
                    }
                    className="px-3 py-1.5 bg-white border text-slate-700 hover:bg-slate-50 rounded-lg text-xs font-semibold flex items-center gap-1 shadow-xs cursor-pointer"
                  >
                    <Plus size={14} /> Add Line
                  </button>
                </div>
              )}
            </fieldset>

            <div className="p-6 bg-white flex justify-between items-center border-b border-slate-100">
              <div className="w-1/2">
                <label className="block text-[11px] text-slate-400 font-medium uppercase mb-1">
                  Operational Remarks
                </label>
                <input
                  type="text"
                  disabled={activeStatus === "Completed"}
                  value={form.remarks}
                  onChange={(e) =>
                    setForm({ ...form, remarks: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border rounded-lg text-xs h-10 focus:outline-none"
                />
              </div>
              <div className="bg-slate-50 rounded-xl p-4 border flex justify-between items-center w-80 border-slate-100">
                <span className="text-xs font-bold text-slate-500 uppercase">
                  Grand Total:
                </span>
                <span className="text-emerald-950 font-black text-lg">
                  LKR {grandTotal.toLocaleString()}
                </span>
              </div>
            </div>

            <div className="p-4 bg-slate-50 flex justify-end gap-2 border-slate-100">
              {activeStatus === "Draft" ? (
                <>
                  {grnId && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleDeleteDraft(grnId)}
                      className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold rounded-lg text-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <Trash2 size={15} /> Delete Draft
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handlePostGRN("Draft")}
                    className="px-4 py-2 bg-slate-200 text-slate-700 font-semibold rounded-lg text-sm cursor-pointer"
                  >
                    Save Draft
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handlePostGRN("Completed")}
                    className="px-6 py-2.5 bg-emerald-900 hover:bg-emerald-800 text-white font-semibold rounded-lg text-sm flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60"
                  >
                    {submitting ? (
                      <Loader2 className="animate-spin" size={16} />
                    ) : (
                      <>
                        <Check size={16} /> Complete GRN & Update Stock
                      </>
                    )}
                  </button>
                </>
              ) : (
                <span className="text-xs text-slate-400 italic p-2">
                  This GRN transaction has been fully finalized and the ledger
                  is locked.
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {isPrintView && (
        <div className="space-y-6">
          {/* Print toolbar — print වෙද්දී hide වෙනවා */}
          <div className="flex justify-between items-center print:hidden">
            <button
              onClick={resetViews}
              className="inline-flex items-center gap-1.5 text-slate-500 hover:text-slate-800 font-medium text-xs bg-white border border-slate-200 px-3 py-1.5 rounded-lg cursor-pointer"
            >
              <ArrowLeft size={14} /> Back to Registry
            </button>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 text-white bg-slate-900 hover:bg-slate-800 font-medium text-xs px-4 py-2 rounded-lg shadow-sm cursor-pointer"
            >
              <Printer size={14} /> Print GRN Challan Statement
            </button>
          </div>

          {/* po-print-overlay class එක නිසා මේ කොටස විතරක් A4 එකේ print වෙනවා */}
          <div className="po-print-overlay bg-white rounded-xl p-8 border border-slate-200 max-w-4xl mx-auto space-y-6 shadow-xs text-slate-800 print:border-none print:rounded-none print:shadow-none print:max-w-none print:p-6">
            <div className="flex justify-between border-b pb-6 border-slate-100">
              <div>
                <h1 className="text-xl font-bold text-slate-900 uppercase tracking-wide">
                  Elisha Clothing Pvt Ltd
                </h1>
                <p className="text-xs text-slate-400 mt-1">
                  Authorized Goods Received Note Statement (GRN)
                </p>
              </div>
              <div className="text-right text-xs space-y-1">
                <div>
                  DATE: <span className="font-medium">{form.grnDate}</span>
                </div>
                <div>
                  REF:{" "}
                  <span className="font-bold text-emerald-950">
                    {getReferenceLabel()}
                  </span>
                </div>
                <div>
                  INVOICE / DC NO:{" "}
                  <span className="font-bold text-slate-900">
                    {form.invoiceNo}
                  </span>
                </div>
                <div>
                  STORED BY:{" "}
                  <span className="font-semibold uppercase text-emerald-900">
                    {activeCreatedBy || currentUsername}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-slate-50 p-4 rounded-lg text-xs space-y-1">
              <div>
                Supplier Context:{" "}
                <span className="font-bold text-slate-900">
                  {suppliers.find((s) => s._id === form.supplier)
                    ?.supplierName || "Print Output / Direct"}
                </span>
              </div>
              <div>
                Vehicle Logistics Tracker:{" "}
                <span className="font-semibold text-slate-700 uppercase">
                  {form.vehicleNo || "N/A"}
                </span>
              </div>
            </div>

            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b-2 bg-slate-50 text-slate-500 font-bold uppercase tracking-wider">
                  <th className="p-3 w-8 text-center">#</th>
                  <th className="p-3">Material / Finished Good Item</th>
                  <th className="p-3">Color Shade</th>
                  <th className="p-3 text-center">UOM</th>
                  <th className="p-3 text-right">Received Qty</th>
                  <th className="p-3 text-right">Unit Price</th>
                  <th className="p-3 text-right">Total (LKR)</th>
                </tr>
              </thead>
              <tbody className="divide-y font-medium">
                {items.map((row, i) => (
                  <tr key={i}>
                    <td className="p-3 text-center text-slate-400">{i + 1}</td>
                    <td className="p-3 font-semibold text-slate-900">
                      {searchableItems.find(
                        (m) => m._id === (row.material?._id || row.material),
                      )?.itemName || "Component"}
                    </td>
                    <td className="p-3 text-slate-600 font-semibold">
                      {(() => {
                        const linkedColor = colors.find(
                          (c) => c._id === (row.color?._id || row.color),
                        );
                        return linkedColor
                          ? linkedColor.colorName ||
                              linkedColor.name ||
                              linkedColor.nameS
                          : "Default";
                      })()}
                    </td>
                    <td className="p-3 text-center">{row.uom}</td>
                    <td className="p-3 text-right font-bold tabular-nums">
                      {row.receivedQty}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {Number(row.unitPrice || 0).toFixed(2)}
                    </td>
                    <td className="p-3 text-right font-black text-emerald-950 tabular-nums">
                      {Number(row.totalPrice || 0).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="border-t-2 pt-4 flex justify-end">
              <div className="w-80 text-sm font-bold text-slate-900 flex justify-between pt-1">
                <span>GRAND TOTAL VALUE:</span>
                <span className="text-emerald-900 text-base tabular-nums">
                  LKR {grandTotal.toLocaleString()}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default GRNRegister;