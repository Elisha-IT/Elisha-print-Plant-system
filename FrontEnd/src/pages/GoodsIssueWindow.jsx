import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Loader2, ArrowLeft, X } from 'lucide-react';

const GoodsIssueWindow = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [issueData, setIssueData] = useState(null);
  const [warehouses, setWarehouses] = useState([]); 
  const [selectedWarehouse, setSelectedWarehouse] = useState(''); 
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const issueResponse = await axios.get(`http://192.168.1.30:5005/api/material-issues`);
        const currentIssue = issueResponse.data.find(i => i._id === id);
        setIssueData(currentIssue);
        
        if (currentIssue && currentIssue.warehouse) {
          setSelectedWarehouse(currentIssue.warehouse._id || currentIssue.warehouse);
        }

        const whResponse = await axios.get(`http://192.168.1.30:5005/api/warehouses`);
        setWarehouses(whResponse.data);
        
        setLoading(false);
      } catch (err) {
        console.error("❌ Failed to load registry data:", err);
        setLoading(false);
      }
    };
    fetchData();
  }, [id]);

  const handleConfirmAndClose = async () => {
    setSubmitting(true);
    try {
      await axios.put(`http://192.168.1.30:5005/api/material-issues/${id}/finalize`, {
        warehouse: selectedWarehouse
      });
      navigate('/material-issuing');
    } catch (err) {
      console.error(err);
      alert("Failed to confirm goods issue.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div className="p-12 text-center text-slate-500 flex items-center justify-center gap-2 font-sans"><Loader2 className="animate-spin text-emerald-800" size={20} /> Loading Goods Issue Sheet...</div>;
  if (!issueData) return <div className="p-8 text-rose-600 font-bold font-sans">Goods Issue Record Not Found.</div>;

  return (
    // 🌟 ✅ FIXED: Uppercase/Shadows ඉවත් කර මුළු පිටුවේම පළලට (w-full) සකස් කළා
    <div className="w-full bg-white min-h-screen p-6 text-xs font-semibold text-slate-800 tracking-tight space-y-6 font-sans antialiased">
      
      {/* HEADER TOP LINE */}
      <div className="border-b border-slate-200 pb-4 flex items-center justify-between w-full">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/material-issuing')} className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 transition-colors border-none"><ArrowLeft size={16} /></button>
          <h1 className="text-base font-bold text-slate-900 tracking-wide">Goods Issue Window - GI{issueData._id?.slice(-6).toUpperCase()}</h1>
        </div>
        <div className="text-slate-500 font-medium">Date: <span className="text-slate-800 font-semibold ml-2">{new Date(issueData.createdAt).toISOString().split('T')[0]}</span></div>
      </div>

      {/* DETAILS PROFILE TOP METRICS */}
      <div className="w-full text-slate-900 text-xs font-semibold pt-1">
        <div className="flex items-center gap-4">
          <span className="text-slate-400 w-24 shrink-0 font-bold">Warehouse:</span>
          <select 
            value={selectedWarehouse}
            onChange={(e) => setSelectedWarehouse(e.target.value)}
            className="px-3 py-1.5 border border-slate-200 bg-white rounded text-slate-800 font-medium focus:outline-none w-full max-w-md shadow-none"
          >
            <option value="">-- Select Target Warehouse --</option>
            {warehouses.map((wh) => (
              <option key={wh._id} value={wh._id}>
                {wh.warehouseCode ? `${wh.warehouseCode} - ` : ''}{wh.warehouseName || wh.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* SCANNER / INPUT FORM GRID (🌟 පිටුව පුරාම සමබරව බෙදී යන Full-Width Grid) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-6 gap-3 pt-2 items-end w-full">
        <div className="w-full">
          <label className="block text-[10px] text-slate-400 font-bold mb-1">SKU / Barcode</label>
          <input type="text" placeholder="Barcode#" className="w-full px-3 py-1.5 border border-slate-200 rounded bg-white text-slate-800 focus:outline-none font-normal shadow-none" />
        </div>
        <div className="w-full md:col-span-2">
          <label className="block text-[10px] text-slate-400 font-bold mb-1">Material</label>
          <input type="text" readOnly value={issueData.material?.materialName || ''} className="w-full px-3 py-1.5 border border-slate-200 rounded bg-slate-50 text-slate-700 focus:outline-none font-normal shadow-none" />
        </div>
        <div className="w-full">
          <label className="block text-[10px] text-slate-400 font-bold mb-1">Colour</label>
          <input type="text" readOnly value={issueData.color?.name || issueData.color?.colorName || ''} className="w-full px-3 py-1.5 border border-slate-200 rounded bg-slate-50 text-slate-700 focus:outline-none font-normal shadow-none" />
        </div>
        <div className="w-full">
          <label className="block text-[10px] text-slate-400 font-bold mb-1">Size</label>
          <input type="text" readOnly value={issueData.size || 'M'} className="w-full px-3 py-1.5 border border-slate-200 rounded bg-slate-50 text-slate-700 focus:outline-none font-normal shadow-none" />
        </div>
        <div className="w-full">
          <button type="button" className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded font-bold w-full transition-all border-none shadow-none">Add +</button>
        </div>
      </div>

      {/* MAIN DATA WORKSHEET TABLE (🌟 දෙකෙළවරටම ලස්සනට විහිදුණු Table එක) */}
      <div className="border border-slate-200 rounded overflow-hidden w-full">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="bg-slate-100 border-b border-slate-200 text-slate-500 font-bold tracking-wider text-[10px]">
              <th className="p-3 px-4">SKU</th>
              <th className="p-3 px-4">Material Code</th>
              <th className="p-3 px-4">Material Name</th>
              <th className="p-3 px-4">Batch</th>
              <th className="p-3 px-4">Colour</th>
              <th className="p-3 px-4">Size</th>
              <th className="p-3 px-4">UOM</th>
              <th className="p-3 px-4 text-right">Qty</th>
              <th className="p-3 px-4 text-right">Cost</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-slate-700 font-medium text-xs bg-white">
            <tr className="hover:bg-slate-50/50 transition-colors">
              <td className="p-3 px-4 text-slate-400">SKU-T-{issueData._id?.slice(-4).toUpperCase()}</td>
              <td className="p-3 px-4 text-slate-900 font-mono">{issueData.material?._id?.slice(-6).toUpperCase()}</td>
              <td className="p-3 px-4 text-slate-900 font-semibold">{issueData.material?.materialName}</td>
              <td className="p-3 px-4 text-slate-400">-</td>
              <td className="p-3 px-4">{issueData.color?.name || issueData.color?.colorName}</td>
              <td className="p-3 px-4"><span className="px-1.5 py-0.5 bg-slate-50 border border-slate-200 rounded text-[11px] font-semibold">{issueData.size || 'M'}</span></td>
              <td className="p-3 px-4 text-slate-400">Pcs</td>
              <td className="p-3 px-4 text-right font-bold text-slate-900 text-sm">{(issueData.issuedQty || 0).toLocaleString()}</td>
              <td className="p-3 px-4 text-right text-slate-400">LKR 0.00</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* REMARKS TEXT AREA */}
      <div className="space-y-1 w-full">
        <label className="block text-[10px] text-slate-400 font-bold">Additional Remarks / Notes</label>
        <textarea defaultValue={`SO Ref: ${issueData.salesOrder?.orderRef || 'N/A'} / E1 4837 / Senara Tex`} className="w-full p-3 border border-slate-200 rounded focus:outline-none text-xs font-normal text-slate-700 bg-white font-sans shadow-none" rows={3} />
      </div>

      {/* ACTION BUTTONS BOTTOM MATRIX (🌟 දකුණු කෙළවරටම සෙට් කර Shadows ඉවත් කරන ලදී) */}
      <div className="flex justify-end gap-2 pt-4 w-full border-t border-slate-100">
        <button 
          onClick={() => navigate('/material-issuing')} 
          className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded font-bold flex items-center gap-1.5 transition-all text-xs border-none shadow-none"
        >
          Delete <X size={14} />
        </button>
        
        <button 
          onClick={() => navigate('/material-issuing')} 
          className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded font-bold transition-all text-xs border-none shadow-none"
        >
          Save
        </button>
        
        <button 
          disabled={submitting || issueData.status === 'FULLY_ISSUED'}
          onClick={handleConfirmAndClose}
          className={`px-5 py-2 text-white rounded font-bold transition-all text-xs border-none shadow-none ${issueData.status === 'FULLY_ISSUED' ? 'bg-slate-400 cursor-not-allowed' : 'bg-emerald-600 hover:bg-emerald-700'}`}
        >
          {submitting ? 'Processing...' : issueData.status === 'FULLY_ISSUED' ? 'Issued & Closed' : 'Confirm & Close'}
        </button>
      </div>

    </div>
  );
};

export default GoodsIssueWindow;