import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom'; // 🌟 Navigation සඳහා සම්බන්ධ කළා මචං
import { Plus, Search, CheckCircle, AlertCircle, Loader2, X } from 'lucide-react'; // 🌟 X අයිකන් එක Modal එක close කරන්න එකතු කළා

const MaterialIssuing = () => {
  const [issuesList, setIssuesList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All'); // Quick filter state
  const navigate = useNavigate(); // 🌟 Router navigation instance එක

  // 🌟 MANUAL ISSUING සඳහා අලුතින් එකතු කළ States:
  const [productionOrders, setProductionOrders] = useState([]);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [manualIssueForm, setManualIssueForm] = useState({
    salesOrderId: '', // 🌟 500 Error එක වැළැක්වීමට Sales Order ID එක මෙතනට එක් කළා
    productionOrderId: '',
    issueDate: new Date().toISOString().split('T')[0],
    items: []
  });
  const [poBOMItems, setPoBOMItems] = useState([]);

  // 🌟 DIRECT AXIOS FETCH FROM BACKEND (Production Orders ද එක්කර ඇත)
  const fetchIssues = async () => {
    try {
      const [response, poRes] = await Promise.all([
        axios.get('http://192.168.1.30:5005/api/material-issues'),
        axios.get('http://192.168.1.30:5005/api/production-orders') // 🌟 Form එකේ Dropdown එකට PO ටික Load කරගැනීමට
      ]);
      setIssuesList(response.data);
      setProductionOrders(poRes.data);
      setLoading(false);
    } catch (err) {
      console.error("❌ Failed to fetch material issues from DB:", err);
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchIssues();
  }, []);

  // 🌟 MANUAL ISSUING FUNCTIONS (500 Error Fix කර ඇත):
  const handleProductionOrderChange = async (poId) => {
    // 🌟 තෝරපු PO එකෙන් Sales Order ID එක ඔටෝම අරගෙන State එකට දායි (Validation error නොඑයි)
    const selectedPO = productionOrders.find(po => po._id === poId);
    const soId = selectedPO?.salesOrder?._id || selectedPO?.salesOrder || '';

    setManualIssueForm(prev => ({ ...prev, productionOrderId: poId, salesOrderId: soId }));
    if (!poId) { setPoBOMItems([]); return; }
    
    try {
      const res = await axios.get(`http://192.168.1.30:5005/api/material-issues/production-order-bom/${poId}`);
      setPoBOMItems(res.data); // BOM එක load වෙනවා
    } catch (err) { 
      console.error("BOM load failed", err); 
    }
  };

  const handleSaveManualIssue = async () => {
    try {
      // 🌟 salesOrderId එකත් සමඟම නිවැරදිව Payload එක යවයි
      const payload = { 
        salesOrderId: manualIssueForm.salesOrderId,
        productionOrderId: manualIssueForm.productionOrderId,
        items: poBOMItems 
      };
      await axios.post('http://192.168.1.30:5005/api/material-issues/manual-issue', payload);
      setIsManualModalOpen(false);
      setManualIssueForm({ salesOrderId: '', productionOrderId: '', issueDate: new Date().toISOString().split('T')[0], items: [] });
      setPoBOMItems([]);
      fetchIssues(); // ලැයිස්තුව update කරන්න
    } catch (err) { 
      alert("Save failed. Please check backend connection."); 
    }
  };

  // 🌟 LIVE SEARCH & STATUS FILTER LOGIC
  const filteredIssues = issuesList.filter(issue => {
    // Optional Chaining (?. ) යොදා Null Pointer Errors වළක්වා ඇත
    const matchesSearch = 
      (issue._id && issue._id.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (issue.salesOrder?.orderRef && issue.salesOrder.orderRef.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (issue.material?.materialName && issue.material.materialName.toLowerCase().includes(searchTerm.toLowerCase()));

    // Status mapping check ('PENDING_ISSUE' -> Draft / Pending)
    const formattedStatus = issue.status === 'PENDING_ISSUE' ? 'Draft / Pending' : 'Fully Issued';
    const matchesStatus = statusFilter === 'All' || formattedStatus === statusFilter;

    return matchesSearch && matchesStatus;
  });

  if (loading) {
    return (
      <div className="p-12 text-sm text-slate-500 flex items-center justify-center gap-2">
        <Loader2 className="animate-spin text-emerald-800" size={20} /> 
        Loading live stock issuing registry...
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* TOP HEADER SECTION */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-4 sm:space-y-0">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Material Issuing</h1>
          <p className="text-sm text-slate-500 mt-1">Track and manage raw materials issued from the store based on approved costing sheets.</p>
        </div>
        
        {/* + ISSUE MATERIALS BUTTON (GREEN THEME) */}
        <button 
          onClick={() => setIsManualModalOpen(true)} // 🌟 මෙතන onClick එක විතරක් දැම්මා
          className="inline-flex items-center justify-center px-4 py-2.5 text-sm font-semibold text-white bg-emerald-900 hover:bg-emerald-800 active:bg-emerald-950 rounded-xl shadow-sm transition-all duration-200 gap-2"
        >
          <Plus size={18} />
          Issue Materials
        </button>
      </div>

      {/* FILTER & SEARCH BAR */}
      <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex flex-col md:flex-row gap-4 justify-between items-center">
        <div className="relative w-full md:w-80">
          <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
            <Search size={18} />
          </span>
          <input 
            type="text" 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by Issue ID, Material or SO..." 
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800 transition-all"
          />
        </div>
        
        {/* Quick Filters */}
        <div className="flex gap-2 self-start md:self-auto overflow-x-auto w-full md:w-auto pb-2 md:pb-0">
          <button 
            onClick={() => setStatusFilter('All')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${statusFilter === 'All' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-slate-50 text-slate-600 hover:bg-slate-100'}`}
          >
            All Issues
          </button>
          <button 
            onClick={() => setStatusFilter('Fully Issued')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${statusFilter === 'Fully Issued' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-slate-50 text-slate-600 hover:bg-slate-100'}`}
          >
            Fully Issued
          </button>
          <button 
            onClick={() => setStatusFilter('Draft / Pending')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${statusFilter === 'Draft / Pending' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-slate-50 text-slate-600 hover:bg-slate-100'}`}
          >
            Draft / Pending
          </button>
        </div>
      </div>

      {/* ISSUING RECORDS TABLE */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/75 border-b border-slate-100 text-slate-400 font-semibold uppercase tracking-wider text-[11px]">
                <th className="p-4 px-6">Issue ID</th>
                <th className="p-4 px-6">Sales Order Ref</th>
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
                  const displayStatus = issue.status === 'PENDING_ISSUE' ? 'Draft / Pending' : 'Fully Issued';
                  
                  return (
                    // 🌟 ✅ FIXED: Details Button එක අයින් කර මුළු Row එකම Clickable කර GoodsIssueWindow එකට Navigate කරයි!
                    <tr 
                      key={issue._id || idx} 
                      onClick={() => navigate(`/material-issuing/view/${issue._id}`)}
                      className="hover:bg-slate-50/60 cursor-pointer transition-colors"
                    >
                      <td className="p-4 px-6 text-sm font-bold text-slate-800 uppercase">
                        {issue._id ? `ISS-${issue._id.slice(-6).toUpperCase()}` : `ISS-NODE-${idx}`}
                      </td>
                      <td className="p-4 px-6">
                        <span className="text-sm font-semibold text-emerald-900 bg-emerald-50/60 rounded-lg px-2.5 py-1 uppercase">
                          {issue.salesOrder?.orderRef || 'SO-UNMAPPED'}
                        </span>
                      </td>
                      <td className="p-4 px-6 text-sm text-slate-800 font-semibold">
                        {issue.material?.materialName || 'Fabric Roll'} <span className="text-xs text-slate-400 font-normal">({issue.size || 'M'})</span>
                      </td>
                      <td className="p-4 px-6 text-sm flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full border border-slate-200 block" style={{ backgroundColor: issue.color?.code || '#ccc' }}></span>
                        {issue.color?.name || issue.color?.colorName || 'Default'}
                      </td>
                      <td className="p-4 px-6 text-sm text-right font-bold text-slate-800">
                        {(issue.issuedQty || 0).toLocaleString()}
                      </td>
                      <td className="p-4 px-6 text-sm text-slate-600 font-medium">
                        {issue.warehouse?.warehouseName || 'Main Store'}
                      </td>
                      <td className="p-4 px-6 text-sm">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold
                          ${displayStatus === 'Fully Issued' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700 border border-amber-200'}
                        `}>
                          {displayStatus === 'Fully Issued' ? <CheckCircle size={12} /> : <AlertCircle size={12} />}
                          {displayStatus}
                        </span>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="7" className="py-16 text-center text-slate-400 italic bg-white">
                    No active material issuing records found matching selection.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 🌟 MANUAL ISSUE MODAL (කිසිදු පරණ UI එකකට බලපෑමක් නොවන පරිදි Modal එකක් පමණක් එකතු කර ඇත) */}
      {isManualModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl w-full max-w-2xl p-6 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-lg font-bold text-slate-900">Manual Material Issue (Draft)</h2>
              <button onClick={() => setIsManualModalOpen(false)} className="text-slate-400 hover:text-slate-600 transition-colors">
                <X size={20} />
              </button>
            </div>
            
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">Issue Date *</label>
                  <input 
                    type="date" 
                    value={manualIssueForm.issueDate} 
                    onChange={(e) => setManualIssueForm({...manualIssueForm, issueDate: e.target.value})} 
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-emerald-800 transition-all"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">Select Production Order *</label>
                  <select 
                    onChange={(e) => handleProductionOrderChange(e.target.value)} 
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-emerald-800 transition-all"
                  >
                    <option value="">-- Choose Production Order --</option>
                    {productionOrders.filter(po => po.status === 'Completed' || (po.bomItems && po.bomItems.length > 0)).map(po => (
                      <option key={po._id} value={po._id}>
                        {po.productionOrderNo} {po.salesOrder?.orderRef ? `- ${po.salesOrder.orderRef}` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {poBOMItems.length > 0 && (
                <div className="border border-slate-100 rounded-xl overflow-hidden mt-4">
                  <div className="bg-slate-50 px-4 py-2 border-b border-slate-100">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">BOM Items to Issue</span>
                  </div>
                  <div className="max-h-60 overflow-y-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-white border-b border-slate-100 text-xs font-semibold text-slate-400 sticky top-0">
                        <tr>
                          <th className="p-3 px-4">Material Detail</th>
                          <th className="p-3 px-4">Color Shade</th>
                          <th className="p-3 px-4 text-right">Required Qty</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-50 text-slate-700 font-medium bg-white">
                        {poBOMItems.map((item, i) => (
                          <tr key={i} className="hover:bg-slate-50/50">
                            <td className="p-3 px-4">{item.materialName || item.material?.materialName}</td>
                            <td className="p-3 px-4 flex items-center gap-2">
                              <span className="w-2.5 h-2.5 rounded-full border border-slate-200 block" style={{ backgroundColor: item.color?.code || item.colorCode || '#ccc' }}></span>
                              {item.colorName || item.color?.colorName || 'Default'}
                            </td>
                            <td className="p-3 px-4 text-right text-emerald-700 font-bold">
                              {Number(item.requiredQty || item.qty || 0).toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                <button 
                  onClick={() => setIsManualModalOpen(false)} 
                  className="px-4 py-2.5 bg-slate-100 text-slate-600 font-semibold rounded-xl text-sm hover:bg-slate-200 transition-all"
                >
                  Cancel
                </button>
                <button 
                  onClick={handleSaveManualIssue} 
                  disabled={!manualIssueForm.productionOrderId || poBOMItems.length === 0}
                  className="px-4 py-2.5 bg-emerald-900 text-white font-semibold rounded-xl text-sm hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  Save as Draft
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default MaterialIssuing;