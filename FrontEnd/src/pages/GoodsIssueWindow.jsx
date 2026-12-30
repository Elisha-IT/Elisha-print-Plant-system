import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Loader2, ArrowLeft, Printer } from "lucide-react";
import API from "../api/axiosInstance";
import PrintDocHeader from "../components/PrintDocHeader";

const GoodsIssueWindow = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [issueData, setIssueData] = useState(null);
  const [warehouses, setWarehouses] = useState([]);
  const [selectedWarehouse, setSelectedWarehouse] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [issueResponse, whResponse] = await Promise.all([
          API.get("/material-issues"),
          API.get("/warehouses"),
        ]);

        const issuesArr = Array.isArray(issueResponse.data)
          ? issueResponse.data
          : issueResponse.data?.data || [];

        const currentIssue = issuesArr.find(
          (i) => String(i._id) === String(id),
        );
        setIssueData(currentIssue || null);

        if (currentIssue?.warehouse) {
          setSelectedWarehouse(
            currentIssue.warehouse._id || currentIssue.warehouse,
          );
        }

        const whArr = Array.isArray(whResponse.data)
          ? whResponse.data
          : whResponse.data?.data || [];
        setWarehouses(whArr);
      } catch (err) {
        console.error("Failed to load goods issue data:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [id]);

  const handleConfirmAndClose = async () => {
    setSubmitting(true);
    try {
      await API.put(`/material-issues/${id}/finalize`, {
        warehouse: selectedWarehouse,
      });
      navigate("/material-issuing");
    } catch (err) {
      console.error(err);
      alert(err.response?.data?.message || "Failed to confirm goods issue.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="p-12 text-center text-slate-500 flex items-center justify-center gap-2 font-sans">
        <Loader2 className="animate-spin text-emerald-800" size={20} /> Loading
        Goods Issue Sheet...
      </div>
    );
  }

  if (!issueData) {
    return (
      <div className="p-8 space-y-4 font-sans">
        <div className="text-rose-600 font-bold">
          Goods Issue Record Not Found.
        </div>
        <button
          type="button"
          onClick={() => navigate("/material-issuing")}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer border-none"
        >
          <ArrowLeft size={14} /> Back to Material Issuing
        </button>
      </div>
    );
  }

  const isFinalized = issueData.status === "FULLY_ISSUED";
  const isSupplierReturn = issueData.issueCategory === "SUPPLIER_RETURN";
  const hasMultiItems =
    Array.isArray(issueData.items) && issueData.items.length > 0;
  const issueItems = hasMultiItems ? issueData.items : [issueData];
  const firstItem = issueItems[0] || {};

  const displayDocNo =
    issueData.issueNo ||
    `${isSupplierReturn ? "RET" : "GI"}-${String(issueData._id || "")
      .slice(-5)
      .toUpperCase()}`;

  const docDate = issueData.dateIssued
    ? new Date(issueData.dateIssued).toISOString().split("T")[0]
    : issueData.createdAt
      ? new Date(issueData.createdAt).toISOString().split("T")[0]
      : "";

  const supplierLabel =
    issueData.supplier?.supplierName ||
    issueData.grnReference?.supplier?.supplierName ||
    "N/A";

  const warehouseLabel = (() => {
    const matched = warehouses.find(
      (w) => String(w._id) === String(selectedWarehouse),
    );
    if (matched) {
      return `${matched.warehouseCode ? `${matched.warehouseCode} - ` : ""}${
        matched.warehouseName || matched.name
      }`;
    }
    return issueData.warehouse?.warehouseName || "Main Store";
  })();

  const totalQty = issueItems.reduce(
    (sum, row) => sum + Number(row.issuedQty ?? row.qty ?? 0),
    0,
  );

  // =========================================================================
  // COMPLETED / FINALIZED STATEMENT VIEW (Matches GRN Completed Challan)
  // =========================================================================
  if (isFinalized) {
    return (
      <div className="po-print-root w-full min-h-screen p-6 space-y-6 font-sans text-slate-800 print:min-h-0 print:p-0 print:space-y-0">
        <div className="flex justify-between items-center print:hidden">
          <button
            type="button"
            onClick={() => navigate("/material-issuing")}
            className="inline-flex items-center gap-1.5 text-slate-600 hover:text-slate-900 font-medium text-xs bg-white border border-slate-200 px-3 py-1.5 rounded-lg cursor-pointer"
          >
            <ArrowLeft size={14} /> Back to Registry
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 text-white bg-slate-900 hover:bg-slate-800 font-medium text-xs px-4 py-2 rounded-lg shadow-xs cursor-pointer border-none"
          >
            <Printer size={14} /> Print Statement
          </button>
        </div>

        <div className="po-print-overlay bg-white rounded-xl p-8 border border-slate-200 max-w-4xl mx-auto space-y-6 shadow-xs print:border-none print:rounded-none print:shadow-none print:max-w-none print:p-0">
          <PrintDocHeader
            docType={isSupplierReturn ? "SUPPLIER_RETURN" : "GI"}
            docNo={displayDocNo}
            date={docDate}
            refLabel="REF"
            refValue={
              isSupplierReturn
                ? issueData.grnReference?.grnNo || "SUP-RETURN"
                : issueData.salesOrder?.orderRef || "DIRECT"
            }
            statusBadge="FULLY ISSUED"
          />

          <div className="bg-slate-50 p-4 rounded-lg text-xs space-y-1 border border-slate-100">
            <div>
              Warehouse:{" "}
              <span className="font-bold text-slate-900">{warehouseLabel}</span>
            </div>
            <div>
              {isSupplierReturn ? "Supplier / Reason:" : "Remarks / Notes:"}{" "}
              <span className="font-medium text-slate-700">
                {isSupplierReturn
                  ? `${supplierLabel} · ${
                      issueData.reason || "Damaged / Rejected"
                    }`
                  : `SO Ref: ${issueData.salesOrder?.orderRef || "N/A"}`}
              </span>
            </div>
          </div>

          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b-2 bg-slate-50 text-slate-500 font-bold uppercase tracking-wider">
                <th className="p-3 w-10 text-center">#</th>
                <th className="p-3">Code</th>
                <th className="p-3">Material Item</th>
                <th className="p-3">Color</th>
                <th className="p-3 text-center">Size</th>
                <th className="p-3 text-center">UOM</th>
                <th className="p-3 text-right">Issued Qty</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {issueItems.map((row, idx) => (
                <tr key={row._id || idx}>
                  <td className="p-3 text-center text-slate-400">{idx + 1}</td>
                  <td className="p-3 font-mono text-slate-600">
                    {row.material?.materialCode ||
                      row.material?._id?.slice(-6).toUpperCase() ||
                      "-"}
                  </td>
                  <td className="p-3 font-semibold text-slate-900">
                    {row.material?.materialName || "Material"}
                  </td>
                  <td className="p-3 text-slate-600">
                    {row.color?.name || row.color?.colorName || "Default"}
                  </td>
                  <td className="p-3 text-center">{row.size || "-"}</td>
                  <td className="p-3 text-center">{row.uom || "Pcs"}</td>
                  <td className="p-3 text-right font-bold text-slate-900 tabular-nums">
                    {Number(row.issuedQty ?? row.qty ?? 0).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="border-t-2 pt-4 flex justify-end">
            <div className="w-72 text-sm font-bold text-slate-900 flex justify-between">
              <span>TOTAL ISSUED QTY:</span>
              <span className="text-emerald-900 tabular-nums">
                {totalQty.toLocaleString()}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // DRAFT / PENDING ISSUE WINDOW
  // =========================================================================
  return (
    <div className="w-full bg-white min-h-screen p-6 text-xs font-semibold text-slate-800 tracking-tight space-y-6 font-sans antialiased">
      <div className="border-b border-slate-200 pb-4 flex items-center justify-between w-full">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate("/material-issuing")}
            className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 transition-colors border-none cursor-pointer"
          >
            <ArrowLeft size={16} />
          </button>
          <h1 className="text-base font-bold text-slate-900 tracking-wide">
            {isSupplierReturn ? "Supplier Return Window" : "Goods Issue Window"}{" "}
            - {displayDocNo}
          </h1>
          {isSupplierReturn && (
            <span className="px-2 py-0.5 text-[10px] rounded bg-rose-50 text-rose-700 border border-rose-200 font-bold">
              SUPPLIER RETURN
            </span>
          )}
        </div>
        <div className="text-slate-500 font-medium">
          Date:{" "}
          <span className="text-slate-800 font-semibold ml-2">
            {issueData.createdAt
              ? new Date(issueData.createdAt).toISOString().split("T")[0]
              : ""}
          </span>
        </div>
      </div>

      <div className="w-full text-slate-900 text-xs font-semibold pt-1">
        <div className="flex items-center gap-4">
          <span className="text-slate-400 w-24 shrink-0 font-bold">
            Warehouse:
          </span>
          <select
            value={selectedWarehouse}
            onChange={(e) => setSelectedWarehouse(e.target.value)}
            className="px-3 py-1.5 border border-slate-200 bg-white rounded text-slate-800 font-medium focus:outline-none w-full max-w-md shadow-none"
          >
            <option value="">-- Select Target Warehouse --</option>
            {warehouses.map((wh) => (
              <option key={wh._id} value={wh._id}>
                {wh.warehouseCode ? `${wh.warehouseCode} - ` : ""}
                {wh.warehouseName || wh.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="border border-slate-200 rounded overflow-hidden w-full">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="bg-slate-100 border-b border-slate-200 text-slate-500 font-bold tracking-wider text-[10px]">
              <th className="p-3 px-4">SKU</th>
              <th className="p-3 px-4">Material Code</th>
              <th className="p-3 px-4">Material Name</th>
              <th className="p-3 px-4">Colour</th>
              <th className="p-3 px-4">Size</th>
              <th className="p-3 px-4">UOM</th>
              <th className="p-3 px-4 text-right">Qty</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-slate-700 font-medium text-xs bg-white">
            {issueItems.map((row, idx) => (
              <tr
                key={row._id || idx}
                className="hover:bg-slate-50/50 transition-colors"
              >
                <td className="p-3 px-4 text-slate-400">
                  SKU-{String(idx + 1).padStart(2, "0")}
                </td>
                <td className="p-3 px-4 text-slate-900 font-mono">
                  {row.material?.materialCode ||
                    row.material?._id?.slice(-6).toUpperCase() ||
                    "-"}
                </td>
                <td className="p-3 px-4 text-slate-900 font-semibold">
                  {row.material?.materialName || "Material"}
                </td>
                <td className="p-3 px-4">
                  {row.color?.name || row.color?.colorName || "Default"}
                </td>
                <td className="p-3 px-4">
                  <span className="px-1.5 py-0.5 bg-slate-50 border border-slate-200 rounded text-[11px] font-semibold">
                    {row.size || "-"}
                  </span>
                </td>
                <td className="p-3 px-4 text-slate-400">{row.uom || "Pcs"}</td>
                <td className="p-3 px-4 text-right font-bold text-slate-900 text-sm">
                  {Number(row.issuedQty ?? row.qty ?? 0).toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="space-y-1 w-full">
        <label className="block text-[10px] text-slate-400 font-bold">
          Additional Remarks / Notes
        </label>
        <textarea
          readOnly
          value={
            isSupplierReturn
              ? `SUPPLIER RETURN | Supplier: ${supplierLabel} | GRN: ${issueData.grnReference?.grnNo || "N/A"} | Reason: ${issueData.reason || "Damaged / Rejected"}`
              : `SO Ref: ${issueData.salesOrder?.orderRef || firstItem.salesOrder?.orderRef || "N/A"}`
          }
          className="w-full p-3 border border-slate-200 rounded focus:outline-none text-xs font-normal text-slate-700 bg-white font-sans shadow-none"
          rows={3}
        />
      </div>

      <div className="flex justify-end gap-2 pt-4 w-full border-t border-slate-100">
        <button
          type="button"
          onClick={() => navigate("/material-issuing")}
          className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded font-bold text-xs border-none cursor-pointer"
        >
          Back
        </button>
        <button
          type="button"
          disabled={submitting}
          onClick={handleConfirmAndClose}
          className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-bold text-xs border-none cursor-pointer"
        >
          {submitting ? "Processing..." : "Confirm & Close"}
        </button>
      </div>
    </div>
  );
};

export default GoodsIssueWindow;
