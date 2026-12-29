import React, { useState, useEffect } from "react";
import {
  Loader2,
  Search,
  ShoppingCart,
  Eye,
  X,
  Save,
  Printer,
  Lock,
  Plus,
  Trash2,
} from "lucide-react";
import API from "../api/axiosInstance";

const isCompletedStatus = (status) =>
  status === "Completed" || status === "Received";

const toLabel = (val, fallback = "") => {
  if (val === null || val === undefined) return fallback;
  if (typeof val === "string" || typeof val === "number") return String(val);
  return String(
    val.abbreviation ||
      val.uomCode ||
      val.code ||
      val.symbol ||
      val.shortName ||
      val.name ||
      val.uomName ||
      val.label ||
      fallback,
  );
};

const getSupplierLabel = (s) =>
  s?.companyName || s?.name || s?.supplierName || "";

const formatPoSerial = (po) => {
  if (po?.poNo && /^PO-\d+$/i.test(po.poNo)) return po.poNo;
  const tail =
    String(po?._id || "")
      .slice(-5)
      .toUpperCase() || "00001";
  return `PO-${tail}`;
};

const emptyPoItem = () => ({
  material: "",
  materialName: "",
  itemCode: "",
  colorName: "Standard",
  uom: "",
  orderedQty: 1,
  unitPrice: 0,
});

const Purchases = () => {
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");

  // Modal / Details View States
  const [selectedPO, setSelectedPO] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editItems, setEditItems] = useState([]);
  const [editSupplier, setEditSupplier] = useState("");
  const [editSupplierId, setEditSupplierId] = useState("");
  const [isSupplierSearchOpen, setIsSupplierSearchOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Direct PO Creation Modal States
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [creatingPo, setCreatingPo] = useState(false);
  const [createForm, setCreateForm] = useState({
    supplierId: "",
    supplierName: "",
    expectedDeliveryDate: "",
    remarks: "",
    items: [emptyPoItem()],
  });

  // Print Document Modal State
  const [printPO, setPrintPO] = useState(null);

  const fetchMastersAndOrders = async () => {
    try {
      setLoading(true);
      const [poRes, supRes, matRes] = await Promise.all([
        API.get("/purchases"),
        API.get("/suppliers").catch(() => ({ data: [] })),
        API.get("/materials").catch(() => ({ data: [] })),
      ]);

      const rows = Array.isArray(poRes.data)
        ? poRes.data
        : poRes.data?.data || [];
      setPurchaseOrders(rows);

      const supRows = Array.isArray(supRes.data)
        ? supRes.data
        : supRes.data?.data || supRes.data?.suppliers || [];
      setSuppliers(supRows);

      const matRows = Array.isArray(matRes.data)
        ? matRes.data
        : matRes.data?.data || [];
      setMaterials(matRows);
    } catch (err) {
      console.error("Error loading purchase orders:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMastersAndOrders();
  }, []);

  const isSelectedCompleted = selectedPO
    ? isCompletedStatus(selectedPO.status)
    : false;

  const filteredSuppliers = suppliers.filter((s) => {
    const q = editSupplier.trim().toLowerCase();
    if (!q) return true;
    return (
      getSupplierLabel(s).toLowerCase().includes(q) ||
      String(s?.name || "").toLowerCase().includes(q) ||
      String(s?.supplierCode || "").toLowerCase().includes(q) ||
      String(s?.phone || "").toLowerCase().includes(q)
    );
  });

  const handleOpenRowClick = (po) => {
    setSelectedPO(po);
    const resolvedName =
      po.supplier && typeof po.supplier === "object"
        ? getSupplierLabel(po.supplier) || po.supplierName || ""
        : po.supplierName === "Select Supplier"
          ? ""
          : po.supplierName || "";

    setEditSupplier(resolvedName);
    setEditSupplierId(po.supplier?._id || po.supplier || "");
    setIsSupplierSearchOpen(false);
    setEditItems(po.items ? po.items.map((i) => ({ ...i })) : []);
    setIsModalOpen(true);
  };

  const handleItemChange = (index, field, value) => {
    if (isSelectedCompleted) return;
    setEditItems((prev) =>
      prev.map((item, idx) =>
        idx === index ? { ...item, [field]: Number(value) || 0 } : item,
      ),
    );
  };

  const handleSavePO = async (e) => {
    e.preventDefault();
    if (!selectedPO || isSelectedCompleted) return;

    if (!editSupplier.trim() || editSupplier.trim() === "Select Supplier") {
      alert("Please search and select a valid Supplier from the system list.");
      return;
    }

    try {
      setSaving(true);
      const totalAmount = editItems.reduce(
        (sum, i) => sum + Number(i.orderedQty || 0) * Number(i.unitPrice || 0),
        0,
      );

      const payload = {
        supplier: editSupplierId || null,
        supplierName: editSupplier.trim(),
        expectedDeliveryDate: selectedPO.expectedDeliveryDate,
        items: editItems,
        remarks: selectedPO.remarks,
        totalAmount,
        status: "Completed",
      };

      const res = await API.put(
        `/purchases/${selectedPO._id}/update`,
        payload,
      );
      const updatedOrder = res.data?.data || res.data || {
        ...selectedPO,
        ...payload,
      };

      alert("Purchase Order finalized and marked as Completed.");
      setSelectedPO(updatedOrder);
      setPurchaseOrders((prev) =>
        prev.map((po) => (po._id === updatedOrder._id ? updatedOrder : po)),
      );
      setIsModalOpen(false);
      await fetchMastersAndOrders();
    } catch (err) {
      console.error("Error saving purchase order:", err);
      alert(
        err.response?.data?.message ||
          "Failed to save changes. Check status enum/validation.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCancelOrder = async (poId) => {
    if (!selectedPO || isSelectedCompleted) return;
    if (!window.confirm("Are you sure you want to cancel this order?")) return;

    try {
      const res = await API.put(`/purchases/${poId}/status`, {
        status: "Cancelled",
      });
      alert("Purchase order cancelled successfully.");
      const updatedOrder = res.data?.data || res.data;
      if (updatedOrder) setSelectedPO(updatedOrder);
      setIsModalOpen(false);
      await fetchMastersAndOrders();
    } catch (err) {
      console.error("Failed to cancel order:", err);
      alert(err.response?.data?.message || "Failed to cancel purchase order.");
    }
  };

  // Direct Supplier PO Handlers
  const handleCreateItemChange = (index, field, value) => {
    setCreateForm((prev) => ({
      ...prev,
      items: prev.items.map((item, idx) => {
        if (idx !== index) return item;
        if (field === "material") {
          const mat = materials.find((m) => String(m._id) === String(value));
          return {
            ...item,
            material: value,
            materialName: toLabel(
              mat?.materialName || mat?.itemName,
              item.materialName,
            ),
            itemCode: toLabel(
              mat?.materialCode || mat?.itemCode,
              item.itemCode,
            ),
            uom: toLabel(mat?.uom, ""),
          };
        }
        if (field === "orderedQty" || field === "unitPrice") {
          return { ...item, [field]: Number(value) || 0 };
        }
        return { ...item, [field]: value };
      }),
    }));
  };

  const handleAddCreateRow = () => {
    setCreateForm((prev) => ({
      ...prev,
      items: [...prev.items, emptyPoItem()],
    }));
  };

  const handleRemoveCreateRow = (index) => {
    setCreateForm((prev) => ({
      ...prev,
      items:
        prev.items.length > 1
          ? prev.items.filter((_, idx) => idx !== index)
          : prev.items,
    }));
  };

  const handleCreateDirectPO = async (e) => {
    e.preventDefault();
    const sup = suppliers.find(
      (s) => String(s._id) === String(createForm.supplierId),
    );
    const resolvedSupplierName =
      getSupplierLabel(sup) || createForm.supplierName.trim();

    if (!resolvedSupplierName) {
      alert("Please select or enter a supplier name.");
      return;
    }

    const validItems = createForm.items
      .filter(
        (it) =>
          toLabel(it.materialName).trim() && Number(it.orderedQty || 0) > 0,
      )
      .map((it) => ({
        material: toLabel(it.material?._id || it.material) || null,
        materialName: toLabel(it.materialName).trim(),
        itemCode: toLabel(it.itemCode).trim(),
        colorName: toLabel(it.colorName).trim(),
        uom: toLabel(it.uom).trim(),
        orderedQty: Number(it.orderedQty || 0),
        unitPrice: Number(it.unitPrice || 0),
      }));

    if (validItems.length === 0) {
      alert("Please add at least one item with a name and ordered quantity.");
      return;
    }

    try {
      setCreatingPo(true);
      await API.post("/purchases/create", {
        productionOrderId: null,
        supplier: sup?._id || null,
        supplierName: resolvedSupplierName,
        expectedDeliveryDate: createForm.expectedDeliveryDate || null,
        items: validItems,
        remarks: createForm.remarks.trim(),
        status: "Pending",
      });

      alert("Direct Purchase Order created successfully.");
      setIsCreateOpen(false);
      setCreateForm({
        supplierId: "",
        supplierName: "",
        expectedDeliveryDate: "",
        remarks: "",
        items: [emptyPoItem()],
      });
      await fetchMastersAndOrders();
    } catch (err) {
      console.error("Error creating direct PO:", err);
      alert(err.response?.data?.message || "Failed to create Purchase Order.");
    } finally {
      setCreatingPo(false);
    }
  };

  const openPrintDocument = (po) => {
    setPrintPO(po);
  };

  const triggerBrowserPrint = () => {
    window.print();
  };

  const filteredPOs = purchaseOrders.filter((po) => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return true;
    return (
      (po.supplierName || "").toLowerCase().includes(term) ||
      (po._id || "").toLowerCase().includes(term) ||
      formatPoSerial(po).toLowerCase().includes(term)
    );
  });

  const editTotalAmount = editItems.reduce(
    (sum, i) => sum + Number(i.orderedQty || 0) * Number(i.unitPrice || 0),
    0,
  );

  const createTotalAmount = createForm.items.reduce(
    (sum, i) => sum + Number(i.orderedQty || 0) * Number(i.unitPrice || 0),
    0,
  );

  if (loading) {
    return (
      <div className="p-12 text-base flex items-center justify-center gap-2 text-slate-500 font-sans tracking-wide">
        <Loader2 className="animate-spin text-emerald-800" size={20} /> Loading
        procurement registry...
      </div>
    );
  }

  return (
    <div className="w-full space-y-6 animate-in fade-in duration-200 text-sm font-normal text-slate-700 font-sans tracking-wide">
      {/* HEADER (Hidden during print) */}
      <div className="print:hidden flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-4 sm:space-y-0 w-full bg-white p-5 rounded-xl border border-slate-200">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight flex items-center gap-2">
            <ShoppingCart className="text-emerald-800" size={22} /> Purchasing &
            Procurement Dashboard
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Manage BOM shortage and direct supplier purchase orders. Completed
            POs are locked for legal audit and print-only.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsCreateOpen(true)}
          className="inline-flex items-center justify-center px-4 py-2.5 text-sm font-medium text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-all gap-2 border-none cursor-pointer"
        >
          <Plus size={17} /> Add Purchase Order
        </button>
      </div>

      {/* SEARCH BAR */}
      <div className="print:hidden bg-white p-4 rounded-xl border border-slate-200 flex items-center w-full">
        <div className="relative w-full max-w-sm">
          <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
            <Search size={18} />
          </span>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by supplier name or PO No..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-normal focus:outline-none focus:border-slate-400 transition-all"
          />
        </div>
      </div>

      {/* PURCHASE ORDERS TABLE */}
      <div className="print:hidden bg-white rounded-xl border border-slate-200 overflow-hidden w-full">
        {filteredPOs.length === 0 ? (
          <div className="p-16 text-center text-slate-400 italic">
            No purchase orders found in registry.
          </div>
        ) : (
          <div className="overflow-x-auto w-full">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-normal tracking-wider text-xs uppercase">
                  <th className="p-4 px-6">PO NO</th>
                  <th className="p-4">Source</th>
                  <th className="p-4">Supplier Name</th>
                  <th className="p-4">Order Date</th>
                  <th className="p-4">Expected Delivery</th>
                  <th className="p-4">Items Count</th>
                  <th className="p-4 text-right">Total Amount (LKR)</th>
                  <th className="p-4 text-center">Status</th>
                  <th className="p-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredPOs.map((po) => {
                  const completed = isCompletedStatus(po.status);
                  const cancelled = po.status === "Cancelled";
                  const isDirect = !po.productionOrder || po.poType === "DIRECT";
                  const totalAmt =
                    po.items?.reduce(
                      (sum, i) =>
                        sum +
                        Number(i.orderedQty || 0) * Number(i.unitPrice || 0),
                      0,
                    ) ||
                    po.totalAmount ||
                    0;

                  const displayStatus = completed
                    ? "Completed"
                    : cancelled
                      ? "Cancelled"
                      : "Draft";

                  return (
                    <tr
                      key={po._id}
                      onClick={() => handleOpenRowClick(po)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="p-4 px-6 font-mono text-xs text-slate-900 font-bold">
                        {formatPoSerial(po)}
                      </td>
                      <td className="p-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-medium border ${
                            isDirect
                              ? "bg-sky-50 text-sky-800 border-sky-200"
                              : "bg-slate-100 text-slate-700 border-slate-200"
                          }`}
                        >
                          {isDirect ? "Direct PO" : "BOM Shortage"}
                        </span>
                      </td>
                      <td className="p-4 font-medium text-slate-900">
                        {po.supplierName}
                      </td>
                      <td className="p-4 text-slate-500">
                        {po.orderDate
                          ? new Date(po.orderDate).toISOString().split("T")[0]
                          : "N/A"}
                      </td>
                      <td className="p-4 text-slate-500">
                        {po.expectedDeliveryDate
                          ? new Date(po.expectedDeliveryDate)
                              .toISOString()
                              .split("T")[0]
                          : "N/A"}
                      </td>
                      <td className="p-4 text-slate-700 font-semibold">
                        {po.items?.length || 0} Items
                      </td>
                      <td className="p-4 text-right font-mono font-bold text-slate-900">
                        LKR {Number(totalAmt).toLocaleString()}
                      </td>

                      <td className="p-4 text-center">
                        <span
                          className={`px-2.5 py-1 rounded text-xs font-semibold border inline-flex items-center gap-1 ${
                            completed
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : cancelled
                                ? "bg-rose-50 text-rose-700 border-rose-200"
                                : "bg-amber-50 text-amber-700 border-amber-200"
                          }`}
                        >
                          {completed && <Lock size={11} />}
                          {displayStatus}
                        </span>
                      </td>

                      <td
                        className="p-4 text-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenRowClick(po)}
                            className="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs transition-all cursor-pointer flex items-center gap-1 border-none font-medium"
                          >
                            <Eye size={12} /> {completed ? "View" : "View & Edit"}
                          </button>
                          {completed && (
                            <button
                              type="button"
                              onClick={() => openPrintDocument(po)}
                              className="px-3 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded text-xs transition-all cursor-pointer flex items-center gap-1 border-none font-medium"
                            >
                              <Printer size={12} /> Print
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* CREATE DIRECT PURCHASE ORDER MODAL */}
      {isCreateOpen && (
        <div className="print:hidden fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-in fade-in duration-150">
          <div className="bg-white w-full max-w-4xl rounded-xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200 border border-slate-200 max-h-[92vh]">
            <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-white shrink-0">
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Plus size={18} className="text-emerald-700" /> Raise Direct
                Supplier Purchase Order
              </h3>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="text-slate-400 hover:text-slate-600 border-none bg-transparent cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <form
              onSubmit={handleCreateDirectPO}
              className="p-6 space-y-5 overflow-y-auto"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-600 uppercase">
                    Supplier *
                  </label>
                  <select
                    value={createForm.supplierId}
                    onChange={(e) => {
                      const supId = e.target.value;
                      const sup = suppliers.find(
                        (s) => String(s._id) === String(supId),
                      );
                      setCreateForm((prev) => ({
                        ...prev,
                        supplierId: supId,
                        supplierName: getSupplierLabel(sup) || prev.supplierName,
                      }));
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                  >
                    <option value="">-- Select Supplier --</option>
                    {suppliers.map((s) => (
                      <option key={s._id} value={s._id}>
                        {getSupplierLabel(s)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-600 uppercase">
                    Supplier Name (Manual)
                  </label>
                  <input
                    type="text"
                    value={createForm.supplierName}
                    onChange={(e) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        supplierName: e.target.value,
                      }))
                    }
                    placeholder="Or type supplier name..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-600 uppercase">
                    Expected Delivery
                  </label>
                  <input
                    type="date"
                    value={createForm.expectedDeliveryDate}
                    onChange={(e) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        expectedDeliveryDate: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <label className="block text-xs font-semibold text-slate-600 uppercase">
                    Order Items
                  </label>
                  <button
                    type="button"
                    onClick={handleAddCreateRow}
                    className="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium inline-flex items-center gap-1 border-none cursor-pointer"
                  >
                    <Plus size={13} /> Add Row
                  </button>
                </div>

                <div className="border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                        <th className="p-2.5">Catalog Item</th>
                        <th className="p-2.5">Material Name *</th>
                        <th className="p-2.5">Code</th>
                        <th className="p-2.5">Shade</th>
                        <th className="p-2.5">UOM</th>
                        <th className="p-2.5 text-right">Qty *</th>
                        <th className="p-2.5 text-right">Unit Price</th>
                        <th className="p-2.5 text-center w-10"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {createForm.items.map((item, idx) => (
                        <tr key={idx}>
                          <td className="p-2">
                            <select
                              value={item.material}
                              onChange={(e) =>
                                handleCreateItemChange(
                                  idx,
                                  "material",
                                  e.target.value,
                                )
                              }
                              className="w-36 px-2 py-1.5 bg-slate-50 border border-slate-200 rounded text-xs"
                            >
                              <option value="">Custom</option>
                              {materials.map((m) => (
                                <option key={m._id} value={m._id}>
                                  {m.materialName || m.itemName}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="p-2">
                            <input
                              required
                              value={toLabel(item.materialName)}
                              onChange={(e) =>
                                handleCreateItemChange(
                                  idx,
                                  "materialName",
                                  e.target.value,
                                )
                              }
                              placeholder="Material name"
                              className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded text-xs"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              value={toLabel(item.itemCode)}
                              onChange={(e) =>
                                handleCreateItemChange(
                                  idx,
                                  "itemCode",
                                  e.target.value,
                                )
                              }
                              placeholder="MAT"
                              className="w-20 px-2 py-1.5 bg-slate-50 border border-slate-200 rounded text-xs font-mono"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              value={toLabel(item.colorName)}
                              onChange={(e) =>
                                handleCreateItemChange(
                                  idx,
                                  "colorName",
                                  e.target.value,
                                )
                              }
                              placeholder="Standard"
                              className="w-24 px-2 py-1.5 bg-slate-50 border border-slate-200 rounded text-xs"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              value={toLabel(item.uom)}
                              onChange={(e) =>
                                handleCreateItemChange(
                                  idx,
                                  "uom",
                                  e.target.value,
                                )
                              }
                              placeholder="DB UOM"
                              className="w-20 px-2 py-1.5 bg-slate-50 border border-slate-200 rounded text-xs font-mono"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              required
                              type="number"
                              min="0.01"
                              step="any"
                              value={item.orderedQty}
                              onChange={(e) =>
                                handleCreateItemChange(
                                  idx,
                                  "orderedQty",
                                  e.target.value,
                                )
                              }
                              className="w-20 px-2 py-1.5 bg-slate-50 border border-slate-200 rounded text-xs text-right font-mono"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={item.unitPrice}
                              onChange={(e) =>
                                handleCreateItemChange(
                                  idx,
                                  "unitPrice",
                                  e.target.value,
                                )
                              }
                              className="w-24 px-2 py-1.5 bg-slate-50 border border-slate-200 rounded text-xs text-right font-mono"
                            />
                          </td>
                          <td className="p-2 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveCreateRow(idx)}
                              className="p-1 text-slate-400 hover:text-rose-600 bg-transparent border-none cursor-pointer"
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-600 uppercase">
                  Remarks
                </label>
                <textarea
                  value={createForm.remarks}
                  onChange={(e) =>
                    setCreateForm((prev) => ({
                      ...prev,
                      remarks: e.target.value,
                    }))
                  }
                  placeholder="Optional note for supplier / GRN..."
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-lg text-sm h-20 resize-none"
                />
              </div>

              <div className="flex justify-between items-center pt-3 border-t border-slate-100">
                <div className="text-sm font-semibold text-slate-900">
                  Total PO Amount:{" "}
                  <span className="font-mono text-emerald-800 ml-2">
                    LKR {createTotalAmount.toLocaleString()}
                  </span>
                </div>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setIsCreateOpen(false)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-sm border-none cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creatingPo}
                    className="px-5 py-2 bg-emerald-800 hover:bg-emerald-900 text-white rounded-lg text-sm font-medium inline-flex items-center gap-2 border-none cursor-pointer"
                  >
                    {creatingPo ? (
                      <Loader2 className="animate-spin" size={16} />
                    ) : (
                      <>
                        <Save size={16} /> Save Purchase Order
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW / EDIT PURCHASE ORDER MODAL (WITH SYSTEM SUPPLIER LIVE SEARCH) */}
      {isModalOpen && selectedPO && (
        <div className="print:hidden fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-in fade-in duration-150">
          <div className="bg-white w-full max-w-3xl rounded-xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200 border border-slate-200 max-h-[90vh]">
            <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-white shrink-0">
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <ShoppingCart size={18} className="text-slate-500" /> Purchase
                Order Review ({formatPoSerial(selectedPO)})
                {isSelectedCompleted && (
                  <span className="ml-2 px-2 py-0.5 text-xs rounded bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
                    <Lock size={12} /> Locked Legal Document
                  </span>
                )}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 border-none bg-transparent cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <form
              onSubmit={handleSavePO}
              className="p-6 space-y-5 overflow-y-auto"
            >
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1 relative">
                  <label className="block text-xs font-semibold text-slate-600 uppercase">
                    Supplier Name (Search System Suppliers) *
                  </label>
                  <div className="relative">
                    <Search
                      size={15}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      type="text"
                      disabled={isSelectedCompleted}
                      value={editSupplier}
                      placeholder="Search supplier name, code, or phone..."
                      onFocus={() =>
                        !isSelectedCompleted && setIsSupplierSearchOpen(true)
                      }
                      onBlur={() =>
                        setTimeout(() => setIsSupplierSearchOpen(false), 180)
                      }
                      onChange={(e) => {
                        setEditSupplier(e.target.value);
                        setEditSupplierId("");
                        setIsSupplierSearchOpen(true);
                      }}
                      className="w-full pl-9 pr-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-slate-400 disabled:bg-slate-100 disabled:text-slate-600 disabled:cursor-not-allowed"
                    />
                  </div>

                  {!isSelectedCompleted && isSupplierSearchOpen && (
                    <div className="absolute z-50 left-0 right-0 mt-1 max-h-52 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-xl divide-y divide-slate-100">
                      {filteredSuppliers.length > 0 ? (
                        filteredSuppliers.map((s) => {
                          const label = getSupplierLabel(s);
                          return (
                            <button
                              key={s._id}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setEditSupplierId(s._id);
                                setEditSupplier(label);
                                setIsSupplierSearchOpen(false);
                              }}
                              className="w-full px-3.5 py-2 text-left text-xs hover:bg-emerald-50 flex items-center justify-between gap-2 bg-transparent border-none cursor-pointer"
                            >
                              <div>
                                <div className="font-semibold text-slate-800">
                                  {label}
                                </div>
                                {s.name &&
                                  s.companyName &&
                                  s.name !== s.companyName && (
                                    <div className="text-[11px] text-slate-500">
                                      {s.name}
                                    </div>
                                  )}
                              </div>
                              <span className="text-[11px] font-mono text-slate-400 shrink-0">
                                {s.supplierCode || s.phone || ""}
                              </span>
                            </button>
                          );
                        })
                      ) : (
                        <div className="px-3.5 py-2.5 text-xs text-slate-400 italic">
                          No matching suppliers in system
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-600 uppercase">
                    Current Status
                  </label>
                  <div className="px-3.5 py-2 bg-slate-100 rounded-lg text-sm font-semibold text-slate-700 flex items-center justify-between">
                    <span
                      className={`font-bold ${
                        isSelectedCompleted
                          ? "text-emerald-800"
                          : selectedPO.status === "Cancelled"
                            ? "text-rose-700"
                            : "text-amber-700"
                      }`}
                    >
                      {isSelectedCompleted
                        ? "Completed"
                        : selectedPO.status === "Cancelled"
                          ? "Cancelled"
                          : "Draft"}
                    </span>
                    <span className="text-[11px] text-slate-400 italic">
                      {isSelectedCompleted
                        ? "Finalized — editing disabled"
                        : "Save & Complete locks editing"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-600 uppercase">
                  Items & Pricing Matrix
                </label>
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 uppercase">
                        <th className="p-3">Material Name</th>
                        <th className="p-3">Shade</th>
                        <th className="p-3 text-center">UOM</th>
                        <th className="p-3 text-right">Ordered Qty</th>
                        <th className="p-3 text-right">Unit Price (LKR)</th>
                        <th className="p-3 text-right">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {editItems.map((item, idx) => {
                        const subtotal =
                          Number(item.orderedQty || 0) *
                          Number(item.unitPrice || 0);
                        return (
                          <tr key={idx} className="hover:bg-slate-50">
                            <td className="p-3 font-medium text-slate-900">
                              {item.materialName}{" "}
                              <span className="text-xs text-slate-400 font-mono">
                                ({item.itemCode})
                              </span>
                            </td>
                            <td className="p-3 text-slate-600">
                              {item.colorName || "Standard"}
                            </td>
                            <td className="p-3 text-center font-mono text-slate-500">
                              {toLabel(item.uom)}
                            </td>
                            <td className="p-3 text-right">
                              <input
                                type="number"
                                disabled={isSelectedCompleted}
                                value={item.orderedQty}
                                onChange={(e) =>
                                  handleItemChange(
                                    idx,
                                    "orderedQty",
                                    e.target.value,
                                  )
                                }
                                className="w-24 px-2 py-1 bg-slate-50 border border-slate-200 rounded text-right font-mono text-sm focus:outline-none focus:border-slate-400 disabled:bg-slate-100 disabled:text-slate-600 disabled:cursor-not-allowed"
                              />
                            </td>
                            <td className="p-3 text-right">
                              <input
                                type="number"
                                step="any"
                                disabled={isSelectedCompleted}
                                value={item.unitPrice}
                                onChange={(e) =>
                                  handleItemChange(
                                    idx,
                                    "unitPrice",
                                    e.target.value,
                                  )
                                }
                                placeholder="0.00"
                                className="w-28 px-2 py-1 bg-slate-50 border border-slate-200 rounded text-right font-mono text-sm focus:outline-none focus:border-slate-400 disabled:bg-slate-100 disabled:text-slate-600 disabled:cursor-not-allowed"
                              />
                            </td>
                            <td className="p-3 text-right font-mono font-semibold text-slate-900">
                              {subtotal.toLocaleString()}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-100 text-base font-semibold text-slate-900">
                Total PO Amount:{" "}
                <span className="font-mono text-emerald-800 ml-3">
                  LKR {editTotalAmount.toLocaleString()}
                </span>
              </div>

              <div className="flex justify-between items-center pt-4 border-t border-slate-100">
                <div>
                  {!isSelectedCompleted && selectedPO.status !== "Cancelled" && (
                    <button
                      type="button"
                      onClick={() => handleCancelOrder(selectedPO._id)}
                      className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-xs font-semibold cursor-pointer border border-rose-200"
                    >
                      Cancel Order
                    </button>
                  )}
                </div>

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg font-normal border-none cursor-pointer text-sm"
                  >
                    Close
                  </button>

                  {isSelectedCompleted ? (
                    <button
                      type="button"
                      onClick={() => {
                        setIsModalOpen(false);
                        openPrintDocument(selectedPO);
                      }}
                      className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-normal flex items-center gap-2 border-none cursor-pointer text-sm shadow-sm"
                    >
                      <Printer size={16} /> Print PO Document
                    </button>
                  ) : (
                    selectedPO.status !== "Cancelled" && (
                      <button
                        type="submit"
                        disabled={saving}
                        className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-normal flex items-center gap-2 border-none cursor-pointer text-sm shadow-sm"
                      >
                        {saving ? (
                          <Loader2 className="animate-spin" size={16} />
                        ) : (
                          <>
                            <Save size={16} /> Save Changes & Complete
                          </>
                        )}
                      </button>
                    )
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* LEGAL PRINT DOCUMENT MODAL */}
      {printPO && (
        <div className="po-print-overlay fixed inset-0 bg-slate-900/60 flex items-center justify-center z-50 p-4 print:fixed print:inset-0 print:z-[9999] print:bg-white print:p-0 print:block">
          <div className="bg-white w-full max-w-4xl rounded-xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col print:max-w-none print:max-h-none print:border-none print:rounded-none print:shadow-none">
            <div className="print:hidden p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50">
              <div className="text-xs font-semibold text-slate-600 flex items-center gap-2">
                <Lock size={14} className="text-emerald-700" /> Finalized
                Purchase Order Print Preview
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={triggerBrowserPrint}
                  className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border-none cursor-pointer"
                >
                  <Printer size={14} /> Print Now
                </button>
                <button
                  type="button"
                  onClick={() => setPrintPO(null)}
                  className="p-1.5 text-slate-500 hover:text-slate-800 bg-white border border-slate-200 rounded-lg cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="p-8 space-y-6 overflow-y-auto text-slate-900 print:p-0 print:overflow-visible">
              <div className="flex justify-between items-start border-b-2 border-slate-900 pb-5">
                <div>
                  <h2 className="text-xl font-bold uppercase tracking-wide">
                    Elisha Clothing Pvt Ltd
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Official Purchase Order — Finalized Copy (Read-Only)
                  </p>
                </div>
                <div className="text-right text-xs space-y-1">
                  <div>
                    PO NO:{" "}
                    <strong className="font-mono">
                      {formatPoSerial(printPO)}
                    </strong>
                  </div>
                  <div>
                    STATUS: <strong>{printPO.status}</strong>
                  </div>
                  <div>
                    ORDER DATE:{" "}
                    {printPO.orderDate
                      ? new Date(printPO.orderDate).toISOString().split("T")[0]
                      : "N/A"}
                  </div>
                  <div>
                    EXPECTED DELIVERY:{" "}
                    {printPO.expectedDeliveryDate
                      ? new Date(printPO.expectedDeliveryDate)
                          .toISOString()
                          .split("T")[0]
                      : "N/A"}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-lg border border-slate-200 text-xs">
                <div>
                  <span className="text-slate-500 block uppercase font-semibold">
                    Supplier
                  </span>
                  <strong className="text-sm break-words">
                    {printPO.supplierName || "N/A"}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block uppercase font-semibold">
                    Remarks
                  </span>
                  <span className="break-words">{printPO.remarks || "-"}</span>
                </div>
              </div>

              <table className="w-full text-left text-xs border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-slate-100 uppercase">
                    <th className="p-2.5 border border-slate-300 w-10 text-center">
                      #
                    </th>
                    <th className="p-2.5 border border-slate-300">Material</th>
                    <th className="p-2.5 border border-slate-300">Shade</th>
                    <th className="p-2.5 border border-slate-300 text-center">
                      UOM
                    </th>
                    <th className="p-2.5 border border-slate-300 text-right">
                      Qty
                    </th>
                    <th className="p-2.5 border border-slate-300 text-right">
                      Unit Price (LKR)
                    </th>
                    <th className="p-2.5 border border-slate-300 text-right">
                      Subtotal (LKR)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {(printPO.items || []).map((item, idx) => {
                    const sub =
                      Number(item.orderedQty || 0) *
                      Number(item.unitPrice || 0);
                    return (
                      <tr key={idx}>
                        <td className="p-2.5 border border-slate-300 text-center">
                          {idx + 1}
                        </td>
                        <td className="p-2.5 border border-slate-300 font-medium">
                          {item.materialName}{" "}
                          {item.itemCode ? `(${item.itemCode})` : ""}
                        </td>
                        <td className="p-2.5 border border-slate-300">
                          {item.colorName || "Standard"}
                        </td>
                        <td className="p-2.5 border border-slate-300 text-center">
                          {toLabel(item.uom)}
                        </td>
                        <td className="p-2.5 border border-slate-300 text-right font-mono tabular-nums">
                          {Number(item.orderedQty || 0).toLocaleString()}
                        </td>
                        <td className="p-2.5 border border-slate-300 text-right font-mono tabular-nums">
                          {Number(item.unitPrice || 0).toLocaleString(
                            undefined,
                            { minimumFractionDigits: 2 },
                          )}
                        </td>
                        <td className="p-2.5 border border-slate-300 text-right font-mono font-semibold tabular-nums">
                          {sub.toLocaleString(undefined, {
                            minimumFractionDigits: 2,
                          })}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <div className="flex justify-end">
                <div className="w-72 border-t-2 border-slate-900 pt-2 flex justify-between text-sm font-bold">
                  <span>TOTAL PO AMOUNT</span>
                  <span className="font-mono tabular-nums">
                    LKR{" "}
                    {(
                      printPO.items?.reduce(
                        (sum, i) =>
                          sum +
                          Number(i.orderedQty || 0) *
                            Number(i.unitPrice || 0),
                        0,
                      ) ||
                      printPO.totalAmount ||
                      0
                    ).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-8 pt-14 text-center text-[11px] uppercase font-semibold text-slate-600">
                <div className="border-t border-slate-400 pt-2">
                  Prepared By
                </div>
                <div className="border-t border-slate-400 pt-2">
                  Checked By
                </div>
                <div className="border-t border-slate-400 pt-2">
                  Authorized Signature
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Purchases;