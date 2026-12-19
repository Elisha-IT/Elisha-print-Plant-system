import React, { useState, useEffect } from 'react';
import axios from 'axios';
// 🌟 ✅ FIXED: X icon එක මෙතනට නිවැරදිව Import කළා මචං!
import { Plus, Search, Loader2, Package, X } from 'lucide-react';

// ==========================================
// 🌟 1. ADD MATERIAL MODAL COMPONENT
// ==========================================
const AddMaterialModal = ({ isOpen, onClose, onMaterialAdded }) => {
  const [uoms, setUoms] = useState([]);
  const [colors, setColors] = useState([]);
  const [sizes, setSizes] = useState([]); 

  const [itemCode, setItemCode] = useState('');
  const [materialName, setMaterialName] = useState('');
  const [selectedUom, setSelectedUom] = useState('');
  const [selectedColors, setSelectedColors] = useState([]);
  const [selectedSize, setSelectedSize] = useState(''); 

  const [loadingSizes, setLoadingSizes] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [colorSearch, setColorSearch] = useState('');
  const [isColorDropdownOpen, setIsColorDropdownOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const loadMasters = async () => {
      try {
        setLoadingSizes(true);
        const [uomRes, colorRes, sizeRes] = await Promise.all([
          axios.get('http://192.168.1.30:5005/api/uoms').catch(() => ({ data: [] })),
          axios.get('http://192.168.1.30:5005/api/colors').catch(() => ({ data: [] })),
          axios.get('http://192.168.1.30:5005/api/sizes').catch(() => ({ data: [] }))
        ]);
        setUoms(uomRes.data || []);
        setColors(colorRes.data || []);
        setSizes(sizeRes.data || []);
      } catch (err) {
        console.error("Error loading master data:", err);
      } finally {
        setLoadingSizes(false);
      }
    };
    loadMasters();
  }, [isOpen]);

  const handleColorToggle = (colorId) => {
    if (selectedColors.includes(colorId)) {
      setSelectedColors(selectedColors.filter(id => id !== colorId));
    } else {
      setSelectedColors([...selectedColors, colorId]);
    }
  };

  const filteredColors = colors.filter(c => 
    (c.name || c.colorName || '').toLowerCase().includes(colorSearch.toLowerCase())
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!itemCode || !materialName || !selectedUom) {
      alert("Please fill all required asterisk (*) fields.");
      return;
    }
    try {
      setSubmitting(true);
      const payload = {
        itemCode: itemCode.trim(),
        materialName: materialName.trim(),
        uom: selectedUom,
        colors: selectedColors,
        sizeId: selectedSize || null
      };
      await axios.post('http://192.168.1.30:5005/api/materials', payload);
      setItemCode('');
      setMaterialName('');
      setSelectedUom('');
      setSelectedColors([]);
      setSelectedSize('');
      onMaterialAdded(); 
      onClose(); 
    } catch (err) {
      console.error(err);
      alert(err.response?.data?.message || "Failed to register material profile.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
      <div className="bg-white w-full max-w-md rounded-2xl border border-slate-100 flex flex-col overflow-hidden text-sm font-semibold text-slate-700 shadow-none animate-in zoom-in-95 duration-200">
        <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-white shrink-0">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <Package size={16} className="text-emerald-800" /> Register New Material
          </h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-all border-none"><X size={18} /></button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto max-h-[75vh]">
          <div className="space-y-1">
            <label className="block text-[10px] text-slate-400 font-bold uppercase">Item Code *</label>
            <input type="text" required value={itemCode} onChange={(e) => setItemCode(e.target.value)} placeholder="e.g., MAT-FAB-001" className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-medium focus:outline-none focus:border-slate-400 h-11 text-sm uppercase shadow-none" />
          </div>

          <div className="space-y-1">
            <label className="block text-[10px] text-slate-400 font-bold uppercase">Material Name *</label>
            <input type="text" required value={materialName} onChange={(e) => setMaterialName(e.target.value)} placeholder="e.g., 100% Cotton Navy Fabric" className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-medium focus:outline-none focus:border-slate-400 h-11 text-sm shadow-none" />
          </div>

          <div className="space-y-1">
            <label className="block text-[10px] text-slate-400 font-bold uppercase">UOM (Unit of Measure) *</label>
            <select required value={selectedUom} onChange={(e) => setSelectedUom(e.target.value)} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-slate-400 font-medium h-11 text-sm shadow-none">
              <option value="">-- Select Unit --</option>
              {uoms.map(u => <option key={u._id} value={u._id}>{u.name} ({u.abbreviation})</option>)}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-[10px] text-slate-400 font-bold uppercase">Size Spec (Optional)</label>
            <div className="relative">
              <select value={selectedSize} onChange={(e) => setSelectedSize(e.target.value)} disabled={loadingSizes} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-slate-400 font-semibold text-emerald-950 h-11 text-sm disabled:opacity-60 pr-10 shadow-none">
                <option value="">-- No Size Assigned (Optional) --</option>
                {sizes.filter(s => s.status === 'Active').map(s => <option key={s._id} value={s._id}>{s.sizeCode} {s.sizeDescription ? `- ${s.sizeDescription}` : ''}</option>)}
              </select>
              {loadingSizes && <div className="absolute right-3 top-3"><Loader2 className="animate-spin text-slate-400" size={16} /></div>}
            </div>
          </div>

          <div className="space-y-1 relative">
            <label className="block text-[10px] text-slate-400 font-bold uppercase">Available Colors / Variants</label>
            <div onClick={() => setIsColorDropdownOpen(!isColorDropdownOpen)} className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-400 cursor-pointer h-11 flex items-center justify-between text-xs shadow-none">
              {selectedColors.length === 0 ? "Search & select colors..." : <span className="text-emerald-900 font-bold">{selectedColors.length} Color(s) Selected</span>}
            </div>
            {isColorDropdownOpen && (
              <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg z-50 p-2 space-y-2 max-h-48 overflow-y-auto shadow-none">
                <input type="text" value={colorSearch} onChange={(e) => setColorSearch(e.target.value)} onClick={(e) => e.stopPropagation()} placeholder="Filter colors..." className="w-full px-2 py-1 bg-slate-50 border rounded text-xs focus:outline-none font-medium mb-1 shadow-none" />
                <div className="space-y-1">
                  {filteredColors.map(c => {
                    const isChecked = selectedColors.includes(c._id);
                    return (
                      <div key={c._id} onClick={(e) => { e.stopPropagation(); handleColorToggle(c._id); }} className="flex items-center gap-2 p-1.5 hover:bg-slate-50 rounded cursor-pointer text-xs font-medium">
                        <input type="checkbox" checked={isChecked} onChange={() => {}} className="rounded border-slate-300 text-emerald-900 focus:ring-emerald-900" />
                        <span className="w-2.5 h-2.5 rounded-full border" style={{ backgroundColor: c.colorCode || c.code || '#ccc' }}></span>
                        <span className="text-slate-700">{c.name || c.colorName}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="flex gap-3 pt-3 border-t border-slate-100 shrink-0">
            <button type="button" onClick={onClose} className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-500 font-bold transition-all border-none shadow-none">Cancel</button>
            <button type="submit" disabled={submitting} className="flex-1 py-2.5 bg-emerald-900 hover:bg-emerald-800 text-white rounded-lg font-bold flex items-center justify-center gap-1.5 transition-all border-none shadow-none">
              {submitting ? <Loader2 className="animate-spin" size={14} /> : "Save Item"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ==========================================
// 🌟 2. MAIN MATERIAL REGISTRY COMPONENT FLOW
// ==========================================
const MaterialRegistry = () => {
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);

  const fetchMaterials = async () => {
    try {
      const response = await axios.get('http://192.168.1.30:5005/api/materials');
      setMaterials(response.data || []);
      setLoading(false);
    } catch (err) {
      console.error("❌ Error fetching material grid registry:", err);
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMaterials();
  }, []);

  const filteredMaterials = materials.filter(m => 
    (m.itemCode || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (m.materialName || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (loading) {
    return (
      <div className="p-12 text-sm text-slate-500 flex items-center justify-center gap-2 font-sans">
        <Loader2 className="animate-spin text-emerald-800" size={20} /> Loading stock material profiles registry...
      </div>
    );
  }

  return (
    <div className="w-full space-y-6 animate-in fade-in duration-200 font-sans text-xs font-semibold text-slate-800">
      
      {/* HEADER WIDGET */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-4 sm:space-y-0 w-full">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Material Profiles Registry</h1>
          <p className="text-sm text-slate-500 font-normal mt-1">Configure and monitor core raw fabric rolls, buttons, and accessories logs.</p>
        </div>
        
        <button 
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center justify-center px-4 py-2.5 text-sm font-bold text-white bg-emerald-900 hover:bg-emerald-800 rounded-xl transition-all gap-2 border-none shadow-none"
        >
          <Plus size={18} />
          Register New Material
        </button>
      </div>

      {/* FILTER SEARCH FIELD */}
      <div className="bg-white p-4 rounded-xl border border-slate-100 flex items-center w-full shadow-none">
        <div className="relative w-full max-w-md">
          <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400"><Search size={18} /></span>
          <input 
            type="text" 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by Item Code or Material Name..." 
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-normal focus:outline-none focus:border-slate-400 transition-all shadow-none"
          />
        </div>
      </div>

      {/* MAIN DATA SHEET GRID TABLE */}
      <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden w-full shadow-none">
        <div className="overflow-x-auto w-full">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                <th className="p-4 px-6">Item Code</th>
                <th className="p-4 px-6">Material Name</th>
                <th className="p-4 px-6">Unit (UOM)</th>
                <th className="p-4 px-6">Assigned Size</th>
                <th className="p-4 px-6">Color Shading Variants</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700 text-xs">
              {filteredMaterials.length > 0 ? (
                filteredMaterials.map((material, idx) => (
                  <tr key={material._id || idx} className="hover:bg-slate-50/50 transition-colors">
                    <td className="p-4 px-6 font-bold text-slate-900 uppercase tracking-wide font-mono">{material.itemCode}</td>
                    <td className="p-4 px-6 font-semibold text-slate-800">{material.materialName}</td>
                    <td className="p-4 px-6"><span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded text-[11px] font-bold">{material.uom?.name || material.uom || 'Pcs'}</span></td>
                    <td className="p-4 px-6"><span className="px-2 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-100 rounded text-[11px] font-bold">{material.sizeId?.sizeCode || material.size || '-'}</span></td>
                    <td className="p-4 px-6">
                      <div className="flex flex-wrap gap-1.5 items-center">
                        {material.colors && material.colors.length > 0 ? (
                          material.colors.map((c, cIdx) => (
                            <span key={c._id || cIdx} className="inline-flex items-center gap-1 px-2 py-0.5 border border-slate-200 bg-white rounded-md text-[11px] font-medium text-slate-600">
                              <span className="w-2 h-2 rounded-full border border-slate-300 block shrink-0" style={{ backgroundColor: c.colorCode || c.code || '#ccc' }}></span>
                              {c.name || c.colorName || 'Variant'}
                            </span>
                          ))
                        ) : (
                          <span className="text-slate-400 text-[11px] italic font-normal">No color shades mapped</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="5" className="py-16 text-center text-slate-400 italic bg-white font-normal">
                    No matching material master profiles found in database.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AddMaterialModal 
        isOpen={isModalOpen} 
        onClose={() => setIsModalOpen(false)} 
        onMaterialAdded={fetchMaterials} 
      />

    </div>
  );
};

export default MaterialRegistry;