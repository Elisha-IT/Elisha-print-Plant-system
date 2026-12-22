import React, { useState, useEffect } from 'react';
import {
  Search,
  Warehouse,
  Layers,
  DollarSign,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import API from '../api/axiosInstance';

const StockOverview = () => {
  const [stocks, setStocks] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filter States
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedWarehouse, setSelectedWarehouse] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');

  const getItemName = (stock) =>
    stock.finishedGood?.itemName ||
    stock.finishedGood?.name ||
    stock.material?.itemName ||
    stock.material?.materialName ||
    stock.itemName ||
    'Component';

  const getItemCode = (stock) =>
    stock.finishedGood?.itemCode ||
    stock.finishedGood?.code ||
    stock.material?.itemCode ||
    stock.material?.materialCode ||
    stock.itemCode ||
    'N/A';

  const getItemSize = (stock) =>
    stock.size ||
    stock.finishedGood?.size ||
    stock.material?.size ||
    '';

  const getItemCategory = (stock) =>
    stock.finishedGood?.category ||
    stock.material?.category ||
    stock.category ||
    'General';

  const getItemUom = (stock) => {
    const raw =
      stock.finishedGood?.uom ||
      stock.material?.uom ||
      stock.uom;
    if (!raw) return 'Pcs';
    if (typeof raw === 'object') {
      return raw.abbreviation || raw.uomCode || raw.name || 'Pcs';
    }
    return /^[a-f\d]{24}$/i.test(String(raw)) ? 'Pcs' : raw;
  };

  const fetchStockData = async () => {
    try {
      setLoading(true);
      const [stockRes, whRes] = await Promise.all([
        API.get('/stocks').catch(() => ({ data: [] })),
        API.get('/warehouses').catch(() => ({ data: [] })),
      ]);

      const parsedStocks = Array.isArray(stockRes.data)
        ? stockRes.data
        : stockRes.data?.data || [];
      const parsedWarehouses = Array.isArray(whRes.data)
        ? whRes.data
        : whRes.data?.data || [];

      setStocks(parsedStocks);
      setWarehouses(parsedWarehouses);
    } catch (err) {
      console.error('Error fetching inventory ledger:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStockData();
  }, []);

  // Extract Unique Categories for the Filter Dropdown
  const categories = [
    ...new Set(stocks.map((s) => getItemCategory(s)).filter(Boolean)),
  ];

  // Dynamic Filtering Matrix
  const filteredStocks = stocks.filter((stock) => {
    const qty = Number(stock.balanceQty ?? stock.qty) || 0;
    if (qty <= 0) return false; // 0 හෝ negative rows hide කරයි

    const term = searchTerm.trim().toLowerCase();
    const matName = getItemName(stock).toLowerCase();
    const matCode = getItemCode(stock).toLowerCase();
    const matSize = getItemSize(stock).toLowerCase();
    const matchesSearch =
      !term ||
      matName.includes(term) ||
      matCode.includes(term) ||
      matSize.includes(term);

    const matchesWarehouse = selectedWarehouse
      ? String(stock.warehouse?._id || stock.warehouse) ===
        String(selectedWarehouse)
      : true;
    const matchesCategory = selectedCategory
      ? getItemCategory(stock) === selectedCategory
      : true;

    return matchesSearch && matchesWarehouse && matchesCategory;
  });

  // Inventory Metrics
  const totalStockItems = filteredStocks.reduce(
    (sum, s) => sum + (Number(s.balanceQty ?? s.qty) || 0),
    0,
  );
  const totalInventoryValue = filteredStocks.reduce(
    (sum, s) =>
      sum + (Number(s.balanceQty ?? s.qty) || 0) * (Number(s.unitPrice) || 0),
    0,
  );

  return (
    <div className="w-full space-y-6 text-sm font-normal text-slate-700 animate-in fade-in duration-200">
      {/* HEADER BANNER */}
      <div className="flex justify-between items-center bg-white p-5 rounded-xl border border-slate-100">
        <div>
          <h2 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
            <Warehouse className="text-emerald-950" size={22} /> Live Inventory
            Ledger
          </h2>
          <p className="text-slate-400 text-xs mt-0.5">
            Monitor real-time commercial stock balances, GRN IN, GI OUT,
            location-specific nodes and price-wise material evaluations.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchStockData}
          className="p-2 bg-slate-50 border hover:bg-slate-100 rounded-lg text-slate-500 transition-all flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />{' '}
          Refresh Ledger
        </button>
      </div>

      {/* QUICK SUMMARY METRICS CARDS */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-100 flex items-center justify-between shadow-xs">
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
              Total Stored Qty
            </span>
            <h3 className="text-xl font-black text-slate-800 mt-1">
              {totalStockItems.toLocaleString()}{' '}
              <span className="text-xs font-semibold text-slate-400">
                Units
              </span>
            </h3>
          </div>
          <div className="p-3 rounded-lg bg-emerald-50 text-emerald-800">
            <Layers size={20} />
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-100 flex items-center justify-between shadow-xs">
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
              Total Inventory Valuation
            </span>
            <h3 className="text-xl font-black text-emerald-950 mt-1">
              LKR {totalInventoryValue.toLocaleString()}
            </h3>
          </div>
          <div className="p-3 rounded-lg bg-emerald-900 text-white">
            <DollarSign size={20} />
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-100 flex items-center justify-between shadow-xs">
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
              Active Batches Loaded
            </span>
            <h3 className="text-xl font-black text-slate-800 mt-1">
              {filteredStocks.length}{' '}
              <span className="text-xs font-semibold text-slate-400">
                Nodes
              </span>
            </h3>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border text-slate-600">
            <SlidersHorizontal size={20} />
          </div>
        </div>
      </div>

      {/* FILTER CONTROL BAR PANEL */}
      <div className="bg-white p-4 rounded-xl border border-slate-100 grid grid-cols-12 gap-4 items-center shadow-xs">
        <div className="col-span-5 relative">
          <Search className="absolute left-3 top-3 text-slate-400" size={14} />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by Item / Material Name, Code or Size..."
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-slate-400 h-10 text-xs font-medium"
          />
        </div>

        <div className="col-span-4 relative">
          <select
            value={selectedWarehouse}
            onChange={(e) => setSelectedWarehouse(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-slate-400 font-semibold text-emerald-950 h-10 text-xs"
          >
            <option value="">All Warehouses / Depots</option>
            {warehouses.map((w) => (
              <option key={w._id} value={w._id}>
                [{w.warehouseCode}] {w.warehouseName}
              </option>
            ))}
          </select>
        </div>

        <div className="col-span-3 relative">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-slate-400 font-medium h-10 text-xs"
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* LIVE STOCK DATA LEDGER TABLE */}
      <div className="bg-white rounded-xl border border-slate-100 overflow-hidden shadow-xs">
        {loading ? (
          <div className="p-16 text-slate-400 flex items-center justify-center gap-2">
            <Loader2 className="animate-spin text-emerald-900" size={18} />{' '}
            Syncing live stock ledger points...
          </div>
        ) : filteredStocks.length === 0 ? (
          <div className="p-16 text-center text-slate-400 italic">
            No matching inventory batches found with the active filter matrices.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-slate-400 font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-4 px-5">Material / Item Description</th>
                  <th className="py-4 px-5">Category</th>
                  <th className="py-4 px-5">Color Shade</th>
                  <th className="py-4 px-5">Storage Warehouse Node</th>
                  <th className="py-4 px-5 text-right">Unit Price (Cost)</th>
                  <th className="py-4 px-5 text-center">UOM</th>
                  <th className="py-4 px-5 text-right bg-emerald-50/20 text-emerald-900">
                    Available Qty
                  </th>
                  <th className="py-4 px-5 text-right">Stock Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {filteredStocks.map((stock) => {
                  const finalColorName =
                    stock.color?.colorName || stock.color?.name || 'Default';
                  const finalColorCode =
                    stock.color?.colorCode || stock.color?.code || 'N/A';
                  const inQty = Number(stock.inQty) || 0;
                  const outQty = Number(stock.outQty) || 0;
                  const itemQty = Number(stock.balanceQty ?? stock.qty) || 0;
                  const itemPrice = Number(stock.unitPrice) || 0;
                  const sizeLabel = getItemSize(stock);

                  return (
                    <tr
                      key={stock._id}
                      className="hover:bg-slate-50/40 transition-colors"
                    >
                      <td className="py-3.5 px-5">
                        <div className="font-bold text-slate-800">
                          {getItemName(stock)}
                        </div>
                        <div className="text-[10px] text-slate-400 font-semibold uppercase mt-0.5">
                          Code: {getItemCode(stock)}
                          {sizeLabel ? ` · Size: ${sizeLabel}` : ''}
                        </div>
                      </td>

                      <td className="py-3.5 px-5 text-slate-500">
                        <span className="px-2 py-0.5 bg-slate-100 rounded text-xs font-semibold text-slate-600">
                          {getItemCategory(stock)}
                        </span>
                      </td>

                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                          <span
                            className="w-2.5 h-3 rounded-full border"
                            style={{
                              backgroundColor: stock.color?.code || '#ccc',
                            }}
                          />
                          {finalColorName}{' '}
                          <span className="text-slate-400 font-normal">
                            ({finalColorCode})
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-5">
                        <div className="font-bold text-emerald-950 flex items-center gap-1.5">
                          <Warehouse size={12} className="text-slate-400" />
                          {stock.warehouse?.warehouseName || 'Main Depot'}
                        </div>
                        <div className="text-[10px] text-slate-400 uppercase mt-0.5 font-semibold">
                          Node: {stock.warehouse?.warehouseCode || 'WH'}
                        </div>
                      </td>

                      <td className="py-3.5 px-5 text-right text-slate-600">
                        LKR{' '}
                        {itemPrice.toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                        })}
                      </td>

                      <td className="py-3.5 px-5 text-center text-xs text-slate-400 uppercase">
                        {getItemUom(stock)}
                      </td>

                      <td className="py-3.5 px-5 text-right font-semibold text-emerald-700 tabular-nums">
                        +{inQty.toLocaleString()}
                      </td>

                      <td className="py-3.5 px-5 text-right font-semibold text-rose-600 tabular-nums">
                        -{outQty.toLocaleString()}
                      </td>

                      <td
                        className={`py-3.5 px-5 text-right font-black text-sm bg-emerald-50/10 tabular-nums ${
                          itemQty <= 10
                            ? 'text-rose-600 font-bold'
                            : 'text-emerald-900'
                        }`}
                      >
                        {itemQty.toLocaleString()}
                        {itemQty <= 10 && (
                          <span className="block text-[9px] text-rose-400 uppercase tracking-tight font-medium mt-0.5">
                            Low Stock
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-5 text-right font-bold text-slate-900 tabular-nums">
                        LKR {(itemQty * itemPrice).toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default StockOverview;