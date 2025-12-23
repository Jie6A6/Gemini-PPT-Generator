import React, { useState } from 'react';
import { SlideDetail } from '../types';
import { BarChart, Image, Loader2, RefreshCw, Upload, FileText, Sparkles, X, Check } from 'lucide-react';

interface SlidePreviewProps {
  slide: SlideDetail;
  totalSlides: number;
  onRefine: (slide: SlideDetail, instruction: string, additionalText: string, file: File | null) => Promise<void>;
}

const SlidePreview: React.FC<SlidePreviewProps> = ({ slide, totalSlides, onRefine }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [instruction, setInstruction] = useState('');
  const [additionalText, setAdditionalText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

  const handleRefine = async () => {
    if (!instruction.trim() && !additionalText.trim() && !file) return;
    setIsRegenerating(true);
    try {
      await onRefine(slide, instruction, additionalText, file);
      // Reset fields after successful update
      setInstruction('');
      setAdditionalText('');
      setFile(null);
      
      // Show success state briefly before closing
      setShowSuccess(true);
      setTimeout(() => {
        setShowSuccess(false);
        setIsEditing(false);
      }, 1000);

    } catch (error) {
      console.error("Failed to refine slide", error);
    } finally {
      setIsRegenerating(false);
    }
  };

  const hasInput = instruction.trim().length > 0 || additionalText.trim().length > 0 || file !== null;

  return (
    <div className="bg-white rounded-xl shadow-md border border-slate-200 overflow-hidden flex flex-col transition-all duration-300">
      {/* Slide Preview Area */}
      <div className="aspect-video w-full relative flex flex-col group">
        <div className="bg-slate-900 h-2 w-full shrink-0"></div>
        
        <div className="p-6 flex-1 flex flex-col relative bg-white">
          {/* Refine Button Overlay */}
          <div className="absolute top-4 right-4 z-10 opacity-0 group-hover:opacity-100 transition-opacity">
             <button 
               onClick={() => setIsEditing(!isEditing)}
               className="bg-white/90 backdrop-blur text-blue-600 border border-blue-200 hover:bg-blue-50 px-3 py-1.5 rounded-full text-xs font-semibold shadow-sm flex items-center gap-1.5"
             >
               {isEditing ? <X size={12} /> : <Sparkles size={12} />}
               {isEditing ? 'Close Editor' : 'Refine Slide'}
             </button>
          </div>

          {/* Slide Title */}
          <div className="mb-4">
            <h3 className="text-xl font-bold text-slate-800 uppercase tracking-tight">{slide.title}</h3>
            <div className="h-1 w-12 bg-blue-600 mt-2"></div>
          </div>

          {/* Content Layout */}
          <div className="flex flex-1 gap-4">
            {/* Left: Text Content */}
            <div className="flex-1">
               <ul className="space-y-2">
                {slide.content.map((point, idx) => (
                  <li key={idx} className="text-sm text-slate-600 flex items-start">
                    <span className="mr-2 text-blue-500">•</span>
                    {point}
                  </li>
                ))}
              </ul>
              
              {slide.data_insight && (
                 <div className="mt-4 p-3 bg-blue-50 rounded border border-blue-100">
                    <p className="text-xs font-bold text-blue-800 uppercase mb-1">Key Insight</p>
                    <p className="text-sm text-blue-900">{slide.data_insight}</p>
                 </div>
              )}
            </div>

            {/* Right: Visual Placeholder */}
            <div className="w-1/3 flex flex-col gap-2">
              <div className="flex-1 bg-gray-100 rounded border border-dashed border-gray-300 flex flex-col items-center justify-center p-2 text-center">
                {slide.chart_type ? (
                  <>
                    <BarChart className="w-8 h-8 text-indigo-500 mb-2" />
                    <span className="text-xs text-gray-500 font-medium">{slide.chart_type} Chart</span>
                  </>
                ) : (
                  <>
                    <Image className="w-8 h-8 text-gray-400 mb-2" />
                    <span className="text-xs text-gray-500">Image Area</span>
                  </>
                )}
              </div>
              <div className="bg-gray-50 p-2 rounded text-[10px] text-gray-400 italic border border-gray-100 leading-tight">
                 Prompt: {slide.image_prompt.substring(0, 60)}...
              </div>
            </div>
          </div>
          
          {/* Slide Footer */}
          <div className="absolute bottom-4 right-6 text-xs text-gray-300 font-mono">
             {slide.slide_no} / {totalSlides}
          </div>
        </div>

        {/* Loading Overlay for this slide */}
        {isRegenerating && (
          <div className="absolute inset-0 bg-white/80 backdrop-blur-sm z-20 flex items-center justify-center flex-col gap-3">
             <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
             <p className="text-sm font-medium text-slate-600">Refining with Gemini...</p>
          </div>
        )}
      </div>

      {/* Editing Panel */}
      {isEditing && (
        <div className="bg-slate-50 border-t border-slate-200 p-5 space-y-4 animate-in slide-in-from-top-2">
           <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-2">
             <RefreshCw size={12} /> Customize & Regenerate
           </h4>
           
           <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                 <label className="text-xs font-semibold text-slate-700">Instructions / Prompt</label>
                 <textarea 
                    value={instruction}
                    onChange={(e) => setInstruction(e.target.value)}
                    placeholder="Describe changes: 'Make it punchier', 'Switch to Bar Chart', 'Focus on 2024 growth'..."
                    className="w-full text-sm p-3 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none h-24 resize-none transition-all shadow-sm"
                 />
              </div>
              <div className="space-y-2">
                 <label className="text-xs font-semibold text-slate-700">Add Text Context</label>
                 <textarea 
                    value={additionalText}
                    onChange={(e) => setAdditionalText(e.target.value)}
                    placeholder="Paste missing data or specific text you want included..."
                    className="w-full text-sm p-3 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none h-24 resize-none transition-all shadow-sm"
                 />
              </div>
           </div>

           {/* Action Bar */}
           <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
              {/* File Upload */}
              <div className="w-full sm:w-auto">
                <label className={`cursor-pointer flex items-center gap-3 text-xs font-medium p-2 rounded-lg border border-dashed transition-all ${file ? 'bg-blue-50 border-blue-200 text-blue-700' : 'bg-white border-slate-300 text-slate-600 hover:border-blue-400 hover:text-blue-600'}`}>
                    <div className={`p-1.5 rounded ${file ? 'bg-blue-100' : 'bg-slate-100'}`}>
                      <Upload size={14} />
                    </div>
                    <span className="truncate max-w-[200px]">{file ? file.name : "Upload Image Reference (Optional)"}</span>
                    <input 
                      type="file" 
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => setFile(e.target.files?.[0] || null)}
                    />
                    {file && (
                      <button 
                        onClick={(e) => { e.preventDefault(); setFile(null); }} 
                        className="ml-auto p-1 hover:bg-blue-200 rounded-full"
                      >
                        <X size={12} />
                      </button>
                    )}
                 </label>
              </div>

              {/* Action Button */}
              <button 
                onClick={handleRefine}
                disabled={!hasInput && !showSuccess}
                className={`w-full sm:w-auto px-6 py-2.5 rounded-lg font-semibold text-sm flex items-center justify-center gap-2 transition-all shadow-sm
                  ${showSuccess 
                     ? 'bg-green-600 text-white border-green-600'
                     : hasInput 
                        ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-200 translate-y-0' 
                        : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  }`}
              >
                {showSuccess ? (
                   <><Check size={16} /> Updated!</>
                ) : (
                   <><Sparkles size={16} className={hasInput ? "animate-pulse" : ""} /> Regenerate Preview</>
                )}
              </button>
           </div>
        </div>
      )}
    </div>
  );
};

export default SlidePreview;