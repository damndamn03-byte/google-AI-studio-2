import React, { useState, useRef, useCallback } from 'react';
import { 
  FileUp, 
  Settings2, 
  CheckCircle2, 
  XCircle, 
  Loader2, 
  Download, 
  FolderOpen,
  FileText,
  Scan,
  ShieldCheck,
  AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { processPdf, ProcessingResult } from './pdfProcessor';
import JSZip from 'jszip';

interface FileStatus {
  file: File;
  status: 'pending' | 'processing' | 'completed' | 'error';
  result?: ProcessingResult;
  error?: string;
  id: string;
}

type OutputMode = 'both' | 'scanned' | 'digital';

export default function App() {
  const [fileList, setFileList] = useState<FileStatus[]>([]);
  const [outputDir, setOutputDir] = useState<FileSystemDirectoryHandle | null>(null);
  const [outputMode, setOutputMode] = useState<OutputMode>('both');
  const [digitalSuffix, setDigitalSuffix] = useState<string>('_digital');
  const [scannedSuffix, setScannedSuffix] = useState<string>('_scanned');
  const [isProcessing, setIsProcessing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files) return;

    const newFiles: FileStatus[] = Array.from(files).map((file: File) => ({
      file,
      status: 'pending',
      id: Math.random().toString(36).substring(7) + Date.now(),
    }));

    setFileList(prev => [...prev, ...newFiles]);
  };

  const selectDirectory = async () => {
    try {
      // @ts-ignore - showDirectoryPicker is not in standard types yet
      const handle = await window.showDirectoryPicker();
      setOutputDir(handle);
    } catch (err) {
      console.error('Directory selection failed', err);
    }
  };

  const processAll = async () => {
    if (fileList.length === 0) return;
    setIsProcessing(true);

    const updatedList = [...fileList];

    for (let i = 0; i < updatedList.length; i++) {
      const item = updatedList[i];
      if (item.status === 'completed') continue;

      setFileList(prev => prev.map((f, idx) => idx === i ? { ...f, status: 'processing' } : f));

      try {
        const result = await processPdf(item.file);
        
        // If directory is selected, try to save based on output mode
        if (outputDir) {
          const baseName = item.file.name.replace(/\.pdf$/i, '');
          
          if ((outputMode === 'both' || outputMode === 'digital') && result.digitalPdf) {
            const fileName = `${baseName}${digitalSuffix}.pdf`;
            const fileHandle = await outputDir.getFileHandle(fileName, { create: true });
            const writable = await fileHandle.createWritable();
            await writable.write(result.digitalPdf);
            await writable.close();
          }
          
          if ((outputMode === 'both' || outputMode === 'scanned') && result.scannedPdf) {
            const fileName = `${baseName}${scannedSuffix}.pdf`;
            const fileHandle = await outputDir.getFileHandle(fileName, { create: true });
            const writable = await fileHandle.createWritable();
            await writable.write(result.scannedPdf);
            await writable.close();
          }
        }

        setFileList(prev => prev.map((f, idx) => idx === i ? { ...f, status: 'completed', result } : f));
      } catch (err) {
        console.error(`Error processing ${item.file.name}:`, err);
        setFileList(prev => prev.map((f, idx) => idx === i ? { ...f, status: 'error', error: String(err) } : f));
      }
    }

    setIsProcessing(false);
  };

  const downloadResult = (result: ProcessingResult) => {
    const downloadFile = (data: Uint8Array, suffix: string) => {
      const blob = new Blob([data], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = result.fileName.replace(/\.pdf$/i, '') + `_${suffix}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    };

    if ((outputMode === 'both' || outputMode === 'digital') && result.digitalPdf) {
      downloadFile(result.digitalPdf, digitalSuffix.startsWith('_') ? digitalSuffix.slice(1) : digitalSuffix);
    }
    if ((outputMode === 'both' || outputMode === 'scanned') && result.scannedPdf) {
      downloadFile(result.scannedPdf, scannedSuffix.startsWith('_') ? scannedSuffix.slice(1) : scannedSuffix);
    }
  };

  const downloadAllAsZip = async () => {
    const zip = new JSZip();
    fileList.forEach(item => {
      if (item.result) {
        const baseName = item.file.name.replace(/\.pdf$/i, '');
        if ((outputMode === 'both' || outputMode === 'digital') && item.result.digitalPdf) {
          zip.file(`${baseName}${digitalSuffix}.pdf`, item.result.digitalPdf);
        }
        if ((outputMode === 'both' || outputMode === 'scanned') && item.result.scannedPdf) {
          zip.file(`${baseName}${scannedSuffix}.pdf`, item.result.scannedPdf);
        }
      }
    });

    const content = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(content);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pdf_${outputMode}_results.zip`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const clearList = () => {
    setFileList([]);
  };

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-slate-300 font-sans flex flex-col h-screen overflow-hidden border-slate-800 selection:bg-indigo-500/30">
      {/* Header */}
      <header className="h-16 border-b border-slate-800 flex items-center justify-between px-8 bg-[#0F0F12] shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <Scan className="w-5 h-5 text-white" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-white">
            PDF Catalyst <span className="text-slate-500 font-normal">| 批量掃描分離工具</span>
          </h1>
        </div>
        <div className="flex items-center gap-6 text-sm">
          <div className="hidden md:flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${isProcessing ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'}`}></span>
            <span className="text-slate-400 font-mono text-xs uppercase tracking-wider">
              {isProcessing ? '處理中' : '系統就緒'}
            </span>
          </div>
          <button 
            onClick={() => window.open(window.location.href, '_blank')}
            className="flex items-center gap-2 px-4 py-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 transition-all text-xs font-medium"
            title="在新分頁開啟以使用完整功能"
          >
            <FolderOpen size={14} />
            在新分頁開啟 (建議)
          </button>
          <button 
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-2 px-4 py-1.5 rounded-full border border-slate-700 hover:bg-slate-800 hover:text-white transition-all text-xs font-medium"
          >
            <FileUp size={14} />
            新增檔案
          </button>
          <input 
            type="file" 
            ref={fileInputRef} 
            className="hidden" 
            multiple 
            accept=".pdf" 
            onChange={handleFileSelect}
          />
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex overflow-hidden">
        {/* Sidebar */}
        <aside className="w-80 border-r border-slate-800 bg-[#0C0C0F] p-6 flex flex-col gap-8 overflow-y-auto shrink-0">
          <section>
            <h3 className="text-xs font-bold uppercase text-slate-500 mb-4 tracking-widest">處理參數</h3>
            <div className="space-y-5">
              <div className="space-y-3">
                <label className="text-xs text-slate-400 block">輸出檔案選項</label>
                <div className="grid grid-cols-1 gap-2">
                  <button 
                    onClick={() => setOutputMode('both')}
                    className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs transition-all ${outputMode === 'both' ? 'border-indigo-500 bg-indigo-500/10 text-white' : 'border-slate-800 bg-slate-900/50 text-slate-400 hover:border-slate-700'}`}
                  >
                    <span>掃描 + 非掃描</span>
                    {outputMode === 'both' && <CheckCircle2 size={12} className="text-indigo-400" />}
                  </button>
                  <button 
                    onClick={() => setOutputMode('digital')}
                    className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs transition-all ${outputMode === 'digital' ? 'border-indigo-500 bg-indigo-500/10 text-white' : 'border-slate-800 bg-slate-900/50 text-slate-400 hover:border-slate-700'}`}
                  >
                    <span>僅非掃描部分</span>
                    {outputMode === 'digital' && <CheckCircle2 size={12} className="text-indigo-400" />}
                  </button>
                  <button 
                    onClick={() => setOutputMode('scanned')}
                    className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs transition-all ${outputMode === 'scanned' ? 'border-indigo-500 bg-indigo-500/10 text-white' : 'border-slate-800 bg-slate-900/50 text-slate-400 hover:border-slate-700'}`}
                  >
                    <span>僅掃描部分</span>
                    {outputMode === 'scanned' && <CheckCircle2 size={12} className="text-indigo-400" />}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <label className="text-xs text-slate-400">偵測預覽</label>
                  <span className="text-[10px] bg-indigo-500/20 px-1.5 py-0.5 rounded text-indigo-400 font-mono italic">
                    {outputMode === 'both' ? 'SPLIT_BOTH' : outputMode === 'digital' ? 'DIGITAL_ONLY' : 'SCANNED_ONLY'}
                  </span>
                </div>
                <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                  <div className="h-full w-full bg-indigo-500 rounded-full"></div>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-sm">命名規則</label>
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-slate-500 font-mono w-16">非掃描:</span>
                    <input 
                      type="text"
                      value={digitalSuffix}
                      onChange={(e) => setDigitalSuffix(e.target.value)}
                      placeholder="_digital"
                      className="flex-1 bg-slate-900 border border-slate-800 rounded px-2 py-1 text-[10px] font-mono text-indigo-400 focus:outline-none focus:border-indigo-500/50"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-slate-500 font-mono w-16">掃描:</span>
                    <input 
                      type="text"
                      value={scannedSuffix}
                      onChange={(e) => setScannedSuffix(e.target.value)}
                      placeholder="_scanned"
                      className="flex-1 bg-slate-900 border border-slate-800 rounded px-2 py-1 text-[10px] font-mono text-indigo-400 focus:outline-none focus:border-indigo-500/50"
                    />
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between pt-2">
                <label className="text-sm">回存至原資料夾</label>
                <button 
                  onClick={selectDirectory}
                  className={`w-10 h-5 rounded-full flex items-center transition-all px-1 ${outputDir ? 'bg-indigo-600' : 'bg-slate-700'}`}
                >
                  <motion.div 
                    animate={{ x: outputDir ? 20 : 0 }}
                    transition={{ type: "spring", stiffness: 500, damping: 30 }}
                    className="w-3 h-3 bg-white rounded-full shadow-sm"
                  />
                </button>
              </div>
            </div>
          </section>

          <section className="flex-1">
            <h3 className="text-xs font-bold uppercase text-slate-500 mb-4 tracking-widest">儲存設置</h3>
            <div className={`p-4 rounded-xl border border-dashed transition-all ${outputDir ? 'border-indigo-500/50 bg-indigo-500/5' : 'border-slate-700 bg-slate-900/30'}`}>
              <p className="text-xs text-slate-500 leading-relaxed mb-3">
                {outputDir ? '檔案將自動儲存於：' : '按鈕下方選取路徑後將自動儲存'}
              </p>
              <div className="bg-black/60 p-2.5 rounded border border-slate-800 text-[10px] font-mono text-slate-400 break-all leading-relaxed min-h-[40px] flex items-center">
                {outputDir ? outputDir.name : '未選取路徑...'}
              </div>
              {window.self !== window.top && !outputDir && (
                <div className="mt-4 p-3 bg-amber-500/10 border border-amber-500/20 rounded-lg flex gap-2 items-start">
                  <AlertCircle size={14} className="text-amber-500 shrink-0 mt-0.5" />
                  <p className="text-[10px] text-amber-200/70 leading-relaxed">
                    由於瀏覽器安全限制，請點擊右上角「在新分頁中開啟」後，即可使用回存資料夾功能。
                  </p>
                </div>
              )}
              {outputDir && (
                <div className="mt-3 p-2 bg-blue-500/10 border border-blue-500/20 rounded text-[9px] text-blue-300 flex items-start gap-2">
                  <AlertCircle size={12} className="shrink-0 mt-0.5" />
                  <p>若遇到「無法開啟資料夾」報錯，請避免選擇磁碟根目錄或下載、桌面等含有隱藏系統檔的資料夾，建議建立新資料夾作為輸出目標。</p>
                </div>
              )}
            </div>
          </section>

          <div className="space-y-3">
            <button 
              disabled={fileList.length === 0 || isProcessing}
              onClick={processAll}
              className="w-full py-4 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-30 disabled:hover:bg-indigo-600 text-white font-bold rounded-xl shadow-xl shadow-indigo-600/10 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
            >
              {isProcessing ? <Loader2 size={18} className="animate-spin" /> : <ShieldCheck size={18} />}
              開始批量處理
            </button>
            <button 
              onClick={clearList}
              disabled={fileList.length === 0 || isProcessing}
              className="w-full py-2 text-[10px] font-mono text-slate-500 hover:text-slate-300 tracking-widest uppercase transition-colors"
            >
              清除工作列表
            </button>
          </div>
        </aside>

        {/* File Manager */}
        <section className="flex-1 flex flex-col bg-[#0A0A0B] p-8 overflow-hidden">
          <div className="flex items-center justify-between mb-6 shrink-0">
            <div className="flex items-baseline gap-3">
              <h2 className="text-lg font-medium text-white">任務佇列</h2>
              <span className="text-xs font-mono text-slate-500 uppercase">({fileList.length} 檔案)</span>
            </div>
            {fileList.some(f => f.status === 'completed') && (
              <button 
                onClick={downloadAllAsZip}
                className="text-xs text-indigo-400 hover:text-indigo-300 font-medium flex items-center gap-1.5 transition-colors"
              >
                <Download size={14} /> 打包下載
              </button>
            )}
          </div>
          
          <div className="flex-1 border border-slate-800 rounded-xl overflow-hidden bg-[#0F0F12] flex flex-col shadow-2xl">
            <div className="overflow-y-auto flex-1 custom-scrollbar">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-10 bg-[#16161A] shadow-sm">
                  <tr className="text-[10px] font-bold text-slate-500 uppercase tracking-widest border-b border-slate-800">
                    <th className="px-6 py-4">檔案名稱</th>
                    <th className="px-6 py-4">狀態</th>
                    <th className="px-6 py-4">掃描 / 數位</th>
                    <th className="px-6 py-4 text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {fileList.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-32">
                        <div className="flex flex-col items-center justify-center gap-4 text-slate-600">
                          <div className="w-16 h-16 rounded-full bg-slate-800/30 flex items-center justify-center border border-slate-800">
                            <FileText size={24} strokeWidth={1} />
                          </div>
                          <p className="font-mono text-xs uppercase tracking-[0.2em]">尚未載入任何文件</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    <AnimatePresence mode="popLayout">
                      {fileList.map((item) => (
                        <motion.tr 
                          key={item.id}
                          layout
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.95 }}
                          className={`text-sm group transition-colors ${item.status === 'processing' ? 'bg-indigo-500/5' : 'hover:bg-white/[0.02]'}`}
                        >
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <FileText size={16} className={item.status === 'error' ? 'text-rose-500' : 'text-slate-400'} />
                              <span className={`truncate max-w-[240px] font-medium ${item.status === 'error' ? 'text-rose-400' : 'text-slate-200'}`}>
                                {item.file.name}
                              </span>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            {item.status === 'processing' ? (
                              <div className="flex items-center gap-2">
                                <Loader2 size={12} className="animate-spin text-indigo-400" />
                                <span className="text-[10px] font-mono text-indigo-400 uppercase tracking-widest animate-pulse">分析中</span>
                              </div>
                            ) : item.status === 'completed' ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500 text-[10px] font-bold uppercase tracking-tighter border border-emerald-500/20">
                                已完成
                              </span>
                            ) : item.status === 'error' ? (
                              <div className="group relative inline-block">
                                <span className="px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-500 text-[10px] font-bold uppercase tracking-tighter border border-rose-500/20 cursor-help">
                                  失敗
                                </span>
                                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-2 bg-slate-900 text-slate-200 text-[10px] rounded-lg border border-slate-700 w-48 hidden group-hover:block z-50 shadow-xl pointer-events-none">
                                  {item.error || '不明錯誤'}
                                </div>
                              </div>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-500 text-[10px] font-bold uppercase tracking-tighter">
                                等待中
                              </span>
                            )}
                          </td>
                          <td className="px-6 py-4">
                            {item.result ? (
                              <div className="flex items-center gap-4 text-xs font-mono">
                                <div className="flex items-center gap-1.5">
                                  <div className="w-1.5 h-1.5 rounded-full bg-slate-400"></div>
                                  <span className="text-slate-400">{item.result.scannedPagesCount}</span>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <div className="w-1.5 h-1.5 rounded-full bg-indigo-500"></div>
                                  <span className="text-slate-200">{item.result.digitalPagesCount}</span>
                                </div>
                              </div>
                            ) : (
                              <span className="text-slate-600 font-mono text-xs">--</span>
                            )}
                          </td>
                          <td className="px-6 py-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              {item.status === 'completed' && item.result && (
                                <button 
                                  onClick={() => downloadResult(item.result!)}
                                  className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded transition-all"
                                  title="下載結果"
                                >
                                  <Download size={14} />
                                </button>
                              )}
                              <button 
                                onClick={() => setFileList(prev => prev.filter(f => f.id !== item.id))}
                                className="p-1.5 text-slate-600 hover:text-rose-400 hover:bg-rose-500/10 rounded transition-all"
                                title="移除"
                              >
                                <XCircle size={14} />
                              </button>
                            </div>
                          </td>
                        </motion.tr>
                      ))}
                    </AnimatePresence>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="h-12 border-t border-slate-800 bg-[#0F0F12] flex items-center justify-between px-8 text-[11px] font-mono shrink-0">
        <div className="flex gap-8 text-slate-500 uppercase tracking-widest">
          <span>總計檔案: <span className="text-slate-300">{fileList.length}</span></span>
          <span className="hidden sm:inline">引擎版本: <span className="text-slate-300">1.2.0-STABLE</span></span>
          <span className="hidden sm:inline">GPU 編碼: <span className="text-indigo-400">已啟用</span></span>
        </div>
        <div className="flex items-center gap-2 text-slate-500">
          <ShieldCheck size={12} className="text-emerald-500" />
          <span>本地處理・隱私就緒</span>
        </div>
      </footer>

      <style dangerouslySetInnerHTML={{ __html: `
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #1E1E24;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #2D2D35;
        }
      `}} />
    </div>
  );
}
