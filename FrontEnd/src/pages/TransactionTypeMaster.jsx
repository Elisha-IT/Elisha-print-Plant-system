import React, { useState, useEffect } from "react";
import {
  Plus,
  Loader2,
  Tag,
  CheckCircle,
  Pencil,
  XCircle,
  Power,
  X,
} from "lucide-react";
import API from "../api/axiosInstance";

const initialFormState = {
  typeCode: "",
  typeName: "",
  description: "",
  sourceType: "with_po",
  requiresPO: true,
  requiresSupplier: true,
  requiresIssuing: false,
  requiresInvoice: false,
  requiresGRN: false,
  requiresPrintOutput: false,
  requiresQC: false,
  allowsPartialReceipt: true,
  status: "active",
};

const TransactionTypeMaster = () => {
  const [types, setTypes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(initialFormState);

  const fetchTypes = async () => {
    try {
      setLoading(true);
      const res = await API.get("/transaction-types");
      setTypes(res.data.data || res.data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTypes();
  }, []);

  const handleSourceTypeChange = (e) => {
    const value = e.target.value;
    setForm((prev) => ({
      ...prev,
      sourceType: value,
      requiresPO: value === "with_po",
      requiresSupplier: value === "with_po" || value === "with_grn",
      requiresIssuing: value === "with_issuing",
      requiresInvoice: value === "with_invoice",
      requiresGRN: value === "with_grn",
      requiresPrintOutput: value === "with_print_output",
    }));
  };

  const handleEditClick = (t) => {
    setEditingId(t._id);
    setForm({
      typeCode: t.code || t.typeCode || "",
      typeName: t.typeName || t.name || "",
      description: t.description || "",
      sourceType: t.sourceType || "with_po",
      requiresPO: Boolean(t.requiresPO),
      requiresSupplier: Boolean(t.requiresSupplier),
      requiresIssuing: Boolean(t.requiresIssuing),
      requiresInvoice: Boolean(t.requiresInvoice),
      requiresGRN: Boolean(t.requiresGRN),
      requiresPrintOutput: Boolean(t.requiresPrintOutput),
      requiresQC: Boolean(t.requiresQC),
      allowsPartialReceipt:
        t.allowsPartialReceipt !== undefined
          ? Boolean(t.allowsPartialReceipt)
          : true,
      status: t.status || "active",
    });
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setForm(initialFormState);
  };

  const handleToggleStatus = async (t) => {
    const nextStatus = t.status === "inactive" ? "active" : "inactive";
    try {
      await API.put(`/transaction-types/${t._id}`, { status: nextStatus });
      fetchTypes();
    } catch (err) {
      alert(err.response?.data?.message || "Failed to update status");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const payload = {
      code: form.typeCode.trim().toUpperCase(),
      typeName: form.typeName.trim(),
      description: form.description,
      sourceType: form.sourceType,
      requiresPO: form.requiresPO,
      requiresSupplier: form.requiresSupplier,
      requiresIssuing: form.requiresIssuing,
      requiresInvoice: form.requiresInvoice,
      requiresGRN: form.requiresGRN,
      requiresPrintOutput: form.requiresPrintOutput,
      requiresQC: form.requiresQC,
      allowsPartialReceipt: form.allowsPartialReceipt,
      status: form.status || "active",
    };

    try {
      setSubmitting(true);
      if (editingId) {
        await API.put(`/transaction-types/${editingId}`, payload);
        alert("Transaction Type Updated Successfully!");
      } else {
        await API.post("/transaction-types", payload);
        alert("Transaction Type Registered Successfully!");
      }
      handleCancelEdit();
      fetchTypes();
    } catch (err) {
      alert(err.response?.data?.message || "Error saving transaction type");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full space-y-6 text-sm font-normal text-slate-700 animate-in fade-in duration-200">
      <div className="bg-white p-5 rounded-xl border border-slate-100 shadow-xs">
        <h2 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
          <Tag className="text-emerald-900" size={20} /> GRN Transaction Types
          Master
        </h2>
        <p className="text-slate-400 text-xs mt-0.5">
          Register, edit, and manage inbound/return logistics transaction
          categories dynamically.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* LEFT FORM: ADD / EDIT */}
        <div className="bg-white p-6 rounded-xl border border-slate-100 shadow-xs h-fit space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-800 text-sm">
              {editingId ? "Edit Transaction Type" : "Add New Transaction Type"}
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={handleCancelEdit}
                className="text-xs text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 cursor-pointer bg-transparent border-none"
              >
                <X size={14} /> Cancel
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1">
              <label className="block text-[11px] text-slate-400 font-medium uppercase">
                Type Code (Short) *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. RET-SI, RET-GI, RET-SUP"
                value={form.typeCode}
                onChange={(e) =>
                  setForm({ ...form, typeCode: e.target.value.toUpperCase() })
                }
                className="w-full px-3 py-2 bg-slate-50 border rounded-lg text-sm h-10 focus:outline-none uppercase font-bold"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] text-slate-400 font-medium uppercase">
                Type Name *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Sales Invoice Return"
                value={form.typeName}
                onChange={(e) => setForm({ ...form, typeName: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border rounded-lg text-sm h-10 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1 col-span-2">
                <label className="block text-[11px] text-slate-400 font-medium uppercase">
                  Source Type *
                </label>
                <select
                  value={form.sourceType}
                  onChange={handleSourceTypeChange}
                  className="w-full px-3 py-2 bg-slate-50 border rounded-lg text-sm h-10 focus:outline-none font-semibold text-slate-800 cursor-pointer"
                >
                  <option value="with_po">With PO</option>
                  <option value="with_issuing">With Issuing (GI Return)</option>
                  <option value="with_invoice">
                    With Sales Invoice (SI Return)
                  </option>
                  <option value="with_grn">With GRN (Supplier Return)</option>
                  <option value="open_balance">Open Balance</option>
                  <option value="with_print_output">With Print Output</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] text-slate-400 font-medium uppercase">
                Status
              </label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border rounded-lg text-sm h-10 focus:outline-none font-semibold text-slate-800 cursor-pointer"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>

            <div className="p-3 bg-slate-50 rounded-lg border border-slate-100 space-y-2">
              <span className="block text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                Behavior Flags
              </span>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.requiresPO}
                    onChange={(e) =>
                      setForm({ ...form, requiresPO: e.target.checked })
                    }
                    className="w-3.5 h-3.5 text-emerald-900 rounded cursor-pointer"
                  />
                  <span className="font-medium text-slate-700">
                    Requires PO
                  </span>
                </label>

                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.requiresSupplier}
                    onChange={(e) =>
                      setForm({ ...form, requiresSupplier: e.target.checked })
                    }
                    className="w-3.5 h-3.5 text-emerald-900 rounded cursor-pointer"
                  />
                  <span className="font-medium text-slate-700">
                    Requires Supplier
                  </span>
                </label>

                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.requiresIssuing}
                    onChange={(e) =>
                      setForm({ ...form, requiresIssuing: e.target.checked })
                    }
                    className="w-3.5 h-3.5 text-emerald-900 rounded cursor-pointer"
                  />
                  <span className="font-medium text-slate-700">
                    Requires Issuing
                  </span>
                </label>

                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.requiresInvoice}
                    onChange={(e) =>
                      setForm({ ...form, requiresInvoice: e.target.checked })
                    }
                    className="w-3.5 h-3.5 text-emerald-900 rounded cursor-pointer"
                  />
                  <span className="font-medium text-slate-700">
                    Requires Invoice
                  </span>
                </label>

                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.requiresGRN}
                    onChange={(e) =>
                      setForm({ ...form, requiresGRN: e.target.checked })
                    }
                    className="w-3.5 h-3.5 text-emerald-900 rounded cursor-pointer"
                  />
                  <span className="font-medium text-slate-700">
                    Requires GRN
                  </span>
                </label>

                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.requiresQC}
                    onChange={(e) =>
                      setForm({ ...form, requiresQC: e.target.checked })
                    }
                    className="w-3.5 h-3.5 text-emerald-900 rounded cursor-pointer"
                  />
                  <span className="font-medium text-slate-700">
                    Requires QC
                  </span>
                </label>

                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.allowsPartialReceipt}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        allowsPartialReceipt: e.target.checked,
                      })
                    }
                    className="w-3.5 h-3.5 text-emerald-900 rounded cursor-pointer"
                  />
                  <span className="font-medium text-slate-700">
                    Allow Partial
                  </span>
                </label>

                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.requiresPrintOutput}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        requiresPrintOutput: e.target.checked,
                      })
                    }
                    className="w-3.5 h-3.5 text-emerald-900 rounded cursor-pointer"
                  />
                  <span className="font-medium text-slate-700">
                    Requires Print Output
                  </span>
                </label>
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] text-slate-400 font-medium uppercase">
                Description
              </label>
              <textarea
                rows="2"
                placeholder="Enter details..."
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                className="w-full p-3 bg-slate-50 border rounded-lg text-sm focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 bg-emerald-900 hover:bg-emerald-800 text-white rounded-lg font-semibold flex items-center justify-center gap-2 cursor-pointer shadow-xs"
            >
              {submitting ? (
                <Loader2 className="animate-spin" size={16} />
              ) : editingId ? (
                <>
                  <Pencil size={15} /> Update Transaction Type
                </>
              ) : (
                <>
                  <Plus size={16} /> Save Transaction Type
                </>
              )}
            </button>
          </form>
        </div>

        {/* RIGHT TABLE: DIRECTORY */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-100 overflow-hidden shadow-xs h-fit">
          <div className="p-4 border-b border-slate-100 font-semibold text-slate-800 text-sm flex items-center justify-between">
            <span>Transaction Types Directory</span>
            {loading && (
              <Loader2 className="animate-spin text-slate-400" size={16} />
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-slate-400 font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Transaction Type Name</th>
                  <th className="py-3 px-4">Source Type</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {types.map((t) => {
                  const isActive = (t.status || "active") === "active";
                  return (
                    <tr
                      key={t._id}
                      className={`hover:bg-slate-50 transition-colors ${
                        !isActive ? "opacity-60" : ""
                      }`}
                    >
                      <td className="py-3 px-4 font-bold text-emerald-950 font-mono">
                        {t.code || t.typeCode}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800">
                        <div>{t.typeName || t.name}</div>
                        {t.description && (
                          <div className="text-[11px] font-normal text-slate-400">
                            {t.description}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-emerald-800">
                        {t.sourceType}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`px-2 py-0.5 border rounded text-xs font-bold inline-flex items-center gap-1 ${
                            isActive
                              ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                              : "bg-slate-100 border-slate-200 text-slate-500"
                          }`}
                        >
                          {isActive ? (
                            <CheckCircle size={12} />
                          ) : (
                            <XCircle size={12} />
                          )}
                          {isActive ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleEditClick(t)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer border border-slate-200"
                          >
                            <Pencil size={12} /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(t)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold cursor-pointer border ${
                              isActive
                                ? "bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200"
                                : "bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200"
                            }`}
                          >
                            <Power size={12} />
                            {isActive ? "Deactivate" : "Activate"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TransactionTypeMaster;