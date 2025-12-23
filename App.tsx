import React, { useState, useCallback, useEffect } from 'react';
import { 
  Sparkles, 
  FileText, 
  ChevronRight, 
  Layout, 
  Loader2, 
  CheckCircle2, 
  Presentation,
  Download,
  Edit3,
  RefreshCw,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  FileBox,
  UploadCloud,
  LogIn,
  Key
} from 'lucide-react';
import { generateOutline, generateSlideDetails, refineSlide, setGlobalApiKey } from './services/geminiService';
import { generatePPTX } from './services/pptService';
import { AppStep, OutlineResponse, DetailedDeckResponse, OutlineItem, SlideDetail } from './types';
import SlidePreview from './components/SlidePreview';

const App: React.FC = () => {
  // State
  const [step, setStep] = useState<AppStep>(AppStep.INPUT);
  const [topic, setTopic] = useState('');
  const [material, setMaterial] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [templateFile, setTemplateFile] = useState<File | null>(null);
  
  // Auth State
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [manualKey, setManualKey] = useState('');
  
  // Data State
  const [outlineData, setOutlineData] = useState<OutlineResponse | null>(null);
  const [deckData, setDeckData] = useState<DetailedDeckResponse | null>(null);

  useEffect(() => {
    checkAuth();
  }, []);

  const checkAuth = async () => {
    try {
      // Check for local storage key first
      const storedKey = localStorage.getItem('gemini_api_key');
      if (storedKey) {
        setGlobalApiKey(storedKey);
        setIsAuthenticated(true);
        return;
      }

      // Fallback to IDX environment check
      if (window.aistudio && await window.aistudio.hasSelectedApiKey()) {
        setIsAuthenticated(true);
      } else if (process.env.API_KEY) {
         // Environment variable fallback
         setIsAuthenticated(true);
      } else {
        setIsAuthenticated(false);
      }
    } catch (e) {
      console.error("Auth check failed", e);
    }
  };

  const handleLogin = async () => {
    if (window.aistudio) {
      try {
        await window.aistudio.openSelectKey();
        setIsAuthenticated(true);
      } catch (e) {
        console.error("Login failed", e);
      }
    } else {
      // If not in IDX, we just rely on the manual key input which is shown in the UI
      alert("Please enter your API Key in the field provided.");
    }
  };

  const handleManualKeySubmit = (e: React.FormEvent) => {
      e.preventDefault();
      if(manualKey.trim().length > 10) {
          setGlobalApiKey(manualKey);
          setIsAuthenticated(true);
      }
  };

  const handleLogout = () => {
      localStorage.removeItem('gemini_api_key');
      setIsAuthenticated(false);
      setManualKey('');
  }

  // Handlers
  const handleGenerateOutline = useCallback(async () => {
    if (!isAuthenticated) {
        return;
    }
    if (!topic.trim() || !material.trim()) {
      setError("Please provide both a topic and source material.");
      return;
    }
    setError(null);
    setIsLoading(true);
    try {
      const result = await generateOutline(topic, material);
      setOutlineData(result);
      setStep(AppStep.OUTLINE_REVIEW);
    } catch (err: any) {
      console.error(err);
      setError("Failed to generate outline. Please check your API Key and try again.");
    } finally {
      setIsLoading(false);
    }
  }, [topic, material, isAuthenticated]);

  const handleGenerateDetails = useCallback(async () => {
    if (!outlineData) return;
    setError(null);
    setIsLoading(true);
    setStep(AppStep.GENERATING_DETAILS);
    
    try {
      const result = await generateSlideDetails(outlineData, material);
      setDeckData(result);
      setStep(AppStep.PREVIEW);
    } catch (err: any) {
      console.error(err);
      setError("Failed to generate slide details. The model might be busy.");
      setStep(AppStep.OUTLINE_REVIEW); // Go back
    } finally {
      setIsLoading(false);
    }
  }, [outlineData, material]);

  const handleRefineSlide = async (slide: SlideDetail, instruction: string, additionalText: string, file: File | null) => {
     let imagePart = undefined;
     if (file) {
        // Convert file to base64
        const reader = new FileReader();
        const base64Promise = new Promise<string>((resolve, reject) => {
            reader.onload = () => {
               const result = reader.result as string;
               // Split data:image/png;base64,
               resolve(result.split(',')[1]);
            };
            reader.onerror = reject;
        });
        reader.readAsDataURL(file);
        const base64Data = await base64Promise;
        imagePart = { mimeType: file.type, data: base64Data };
     }

     try {
       const updatedSlide = await refineSlide(slide, instruction, additionalText, imagePart);
       
       if (deckData) {
         const newSlides = deckData.slides.map(s => 
            s.slide_no === updatedSlide.slide_no ? updatedSlide : s
         );
         setDeckData({ ...deckData, slides: newSlides });
       }
     } catch (err) {
       console.error("Error refining slide:", err);
       alert("Failed to regenerate slide. Please try again.");
     }
  };

  const handleExportPPT = async () => {
    if (!deckData) return;
    try {
        await generatePPTX(deckData, topic);
    } catch (e) {
        console.error("PPT Generation failed", e);
        alert("Failed to create PPT file.");
    }
  };

  const handleDownloadJSON = () => {
    if (!deckData) return;
    
    const exportData = {
       ...deckData,
       template_file: templateFile ? templateFile.name : null,
       generated_at: new Date().toISOString()
    };

    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(exportData, null, 2));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", `gemini_flow_${topic.replace(/\s+/g, '_')}.json`);
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
  };

  const removeOutlineItem = (index: number) => {
    if (!outlineData) return;
    const newOutline = [...outlineData.outline];
    newOutline.splice(index, 1);
    const renumbered = newOutline.map((item, i) => ({ ...item, slide_no: i + 1 }));
    setOutlineData({ ...outlineData, outline: renumbered });
  };

  const updateOutlineItem = (index: number, field: keyof OutlineItem, value: string) => {
    if (!outlineData) return;
    const newOutline = [...outlineData.outline];
    newOutline[index] = { ...newOutline[index], [field]: value };
    setOutlineData({ ...outlineData, outline: newOutline });
  };

  const moveSlide = (index: number, direction: 'up' | 'down') => {
    if (!outlineData) return;
    const newOutline = [...outlineData.outline];
    
    if (direction === 'up' && index > 0) {
      [newOutline[index], newOutline[index - 1]] = [newOutline[index - 1], newOutline[index]];
    } else if (direction === 'down' && index < newOutline.length - 1) {
      [newOutline[index], newOutline[index + 1]] = [newOutline[index + 1], newOutline[index]];
    }
    const renumbered = newOutline.map((item, i) => ({ ...item, slide_no: i + 1 }));
    setOutlineData({ ...outlineData, outline: renumbered });
  };

  const addSlide = () => {
    if (!outlineData) return;
    const newSlide: OutlineItem = {
      slide_no: outlineData.outline.length + 1,
      title: "New Slide Topic",
      type: "Content",
      user_instruction: ""
    };
    setOutlineData({
      ...outlineData,
      outline: [...outlineData.outline, newSlide]
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-gradient-to-br from-blue-600 to-indigo-600 p-2 rounded-lg text-white">
               <Sparkles size={20} />
            </div>
            <div>
              <h1 className="font-bold text-xl tracking-tight text-slate-800">Gemini-Flow</h1>
              <p className="text-[10px] text-slate-500 font-medium uppercase tracking-wider">PPT Intelligence System</p>
            </div>
          </div>
          
          <div className="flex items-center gap-6">
              {/* Login Status */}
              <div className="hidden md:block">
                 {isAuthenticated ? (
                     <div className="flex items-center gap-1 text-xs font-medium text-green-600 bg-green-50 px-2 py-1 rounded-full border border-green-100 cursor-pointer" onClick={handleLogout} title="Click to logout/clear key">
                         <div className="w-1.5 h-1.5 rounded-full bg-green-500"></div>
                         Gemini Connected
                     </div>
                 ) : (
                     <div className="text-xs font-medium text-slate-400">
                        No API Key Detected
                     </div>
                 )}
              </div>

             <div className="h-6 w-[1px] bg-slate-200"></div>

             {/* Steps */}
             <div className="flex items-center gap-4 text-sm font-medium text-slate-500">
                <div className={`flex items-center gap-2 ${step === AppStep.INPUT ? 'text-blue-600' : ''}`}>
                    <span className="w-6 h-6 rounded-full border border-current flex items-center justify-center text-xs">1</span>
                    <span className="hidden sm:inline">Input</span>
                </div>
                <div className="w-4 h-[1px] bg-slate-200"></div>
                <div className={`flex items-center gap-2 ${step === AppStep.OUTLINE_REVIEW ? 'text-blue-600' : ''}`}>
                    <span className="w-6 h-6 rounded-full border border-current flex items-center justify-center text-xs">2</span>
                    <span className="hidden sm:inline">Outline</span>
                </div>
                <div className="w-4 h-[1px] bg-slate-200"></div>
                <div className={`flex items-center gap-2 ${step === AppStep.PREVIEW ? 'text-blue-600' : ''}`}>
                    <span className="w-6 h-6 rounded-full border border-current flex items-center justify-center text-xs">3</span>
                    <span className="hidden sm:inline">Result</span>
                </div>
             </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-12">
        
        {/* Error Banner */}
        {error && (
          <div className="mb-8 bg-red-50 text-red-700 border border-red-200 p-4 rounded-lg flex items-center gap-3">
             <div className="bg-red-100 p-1 rounded-full"><Loader2 className="w-4 h-4" /></div>
             {error}
          </div>
        )}

        {/* STEP 1: INPUT */}
        {step === AppStep.INPUT && (
          <div className="space-y-8 animate-fade-in">
            <div className="text-center space-y-2 mb-10">
              <h2 className="text-3xl font-bold text-slate-900">Start your presentation draft</h2>
              <p className="text-slate-500">Gemini 3 will analyze your materials and act as a McKinsey consultant to structure your deck.</p>
            </div>

            <div className="bg-white p-8 rounded-2xl shadow-sm border border-slate-200 space-y-6 relative">
              {!isAuthenticated && (
                <div className="absolute inset-0 bg-white/60 backdrop-blur-[2px] z-10 flex items-center justify-center rounded-2xl flex-col gap-4 p-4">
                    <div className="bg-white p-6 rounded-xl shadow-2xl border border-slate-200 max-w-md w-full">
                        <div className="flex flex-col items-center gap-3 mb-4">
                           <div className="bg-blue-100 p-2 rounded-full text-blue-600">
                             <Key size={24} />
                           </div>
                           <h3 className="text-lg font-bold text-slate-800">Enter Gemini API Key</h3>
                           <p className="text-sm text-slate-500 text-center">
                             To use this app outside of Google AI Studio, please provide your API key. It will be saved locally in your browser.
                           </p>
                        </div>
                        
                        <form onSubmit={handleManualKeySubmit} className="space-y-3">
                           <input 
                              type="password" 
                              placeholder="AIzaSy..."
                              value={manualKey}
                              onChange={(e) => setManualKey(e.target.value)}
                              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-sm"
                           />
                           <button 
                             type="submit"
                             className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 rounded-lg transition-colors flex items-center justify-center gap-2"
                           >
                             Save Key & Continue
                           </button>
                        </form>
                        <div className="mt-4 text-center">
                            <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noreferrer" className="text-xs text-blue-600 hover:underline">
                                Get an API Key here
                            </a>
                        </div>
                    </div>
                </div>
              )}
              
              <div className={!isAuthenticated ? "opacity-20 pointer-events-none filter blur-sm" : ""}>
                <div className="space-y-6">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-2">Presentation Topic</label>
                    <input 
                      type="text" 
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      placeholder="e.g. Q3 2024 Financial Performance Analysis"
                      className="w-full px-4 py-3 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-2">
                      Supplementary Material 
                      <span className="ml-2 text-xs font-normal text-slate-400">(Paste reports, notes, or articles)</span>
                    </label>
                    <textarea 
                      value={material}
                      onChange={(e) => setMaterial(e.target.value)}
                      placeholder="Paste your raw text content here..."
                      className="w-full h-64 px-4 py-3 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all resize-none font-mono text-sm leading-relaxed"
                    />
                  </div>
                </div>

                <div className="pt-6 flex justify-end">
                  <button 
                    onClick={handleGenerateOutline}
                    disabled={isLoading || !topic || !material}
                    className="bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white px-8 py-3 rounded-lg font-medium flex items-center gap-2 transition-all shadow-lg shadow-blue-600/20"
                  >
                    {isLoading ? <Loader2 className="animate-spin" /> : <Sparkles size={18} />}
                    Generate Outline
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: OUTLINE REVIEW */}
        {step === AppStep.OUTLINE_REVIEW && outlineData && (
          <div className="space-y-6">
             <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900">Review Structure</h2>
                  <p className="text-slate-500">Proposed outline for: <span className="font-semibold text-blue-600">{outlineData.topic}</span></p>
                </div>
                <button 
                  onClick={() => setStep(AppStep.INPUT)}
                  className="text-slate-500 hover:text-slate-800 text-sm font-medium px-4 py-2"
                >
                  Back to Input
                </button>
             </div>

             <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                   <div className="flex items-center gap-2 text-sm font-semibold text-slate-600">
                      <Layout size={16} />
                      <span>Slide Plan ({outlineData.outline.length} slides)</span>
                   </div>
                   
                   {/* Template Upload */}
                   <div className="flex items-center gap-3">
                      {templateFile && (
                        <span className="text-xs text-green-600 flex items-center gap-1 bg-green-50 px-2 py-1 rounded">
                           <FileBox size={12} /> {templateFile.name}
                        </span>
                      )}
                      <label className="cursor-pointer text-xs font-medium text-slate-500 hover:text-blue-600 flex items-center gap-1 transition-colors">
                         <UploadCloud size={14} />
                         {templateFile ? 'Change Template' : 'Upload .pptx Template'}
                         <input 
                            type="file" 
                            accept=".pptx" 
                            className="hidden" 
                            onChange={(e) => setTemplateFile(e.target.files?.[0] || null)}
                         />
                      </label>
                   </div>
                </div>

                <div className="divide-y divide-slate-100">
                  {outlineData.outline.map((item, index) => (
                    <div key={index} className="p-4 flex gap-4 hover:bg-slate-50 group transition-colors">
                      
                      {/* Left Controls (Number + Move) */}
                      <div className="w-8 flex flex-col items-center pt-2 gap-2 shrink-0">
                        <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center font-bold text-sm">
                          {item.slide_no}
                        </div>
                        <div className="flex flex-col gap-1 opacity-20 group-hover:opacity-100 transition-opacity">
                            <button 
                                onClick={() => moveSlide(index, 'up')}
                                disabled={index === 0}
                                className="text-slate-400 hover:text-blue-600 disabled:opacity-0"
                                title="Move Up"
                            >
                                <ArrowUp size={14} />
                            </button>
                            <button 
                                onClick={() => moveSlide(index, 'down')}
                                disabled={index === outlineData.outline.length - 1}
                                className="text-slate-400 hover:text-blue-600 disabled:opacity-0"
                                title="Move Down"
                            >
                                <ArrowDown size={14} />
                            </button>
                        </div>
                      </div>
                      
                      {/* Main Input Area */}
                      <div className="flex-1 space-y-3">
                        {/* Title Row */}
                        <div className="flex items-center gap-3">
                            <input 
                              type="text"
                              className="font-semibold text-slate-800 bg-transparent border-b border-transparent focus:border-blue-500 focus:outline-none w-full py-1 hover:border-slate-300 transition-colors"
                              value={item.title}
                              onChange={(e) => updateOutlineItem(index, 'title', e.target.value)}
                              placeholder="Slide Title"
                            />
                            <select 
                              className="text-[10px] uppercase font-bold rounded tracking-wider bg-slate-100 text-slate-500 border-none outline-none cursor-pointer p-1"
                              value={item.type}
                              onChange={(e) => updateOutlineItem(index, 'type', e.target.value)}
                            >
                              <option value="Title">Title</option>
                              <option value="Content">Content</option>
                              <option value="Chart">Chart</option>
                              <option value="Comparison">Comparison</option>
                            </select>
                        </div>
                        
                        {/* Instruction Row */}
                        <div className="relative">
                            <div className="absolute top-2.5 left-2.5 text-slate-400">
                              <Edit3 size={12} />
                            </div>
                            <textarea
                              placeholder="Add specific instructions for this slide (e.g., 'Emphasize Q3 growth', 'Use a pie chart', 'Mention competitor X')..."
                              className="w-full text-xs text-slate-600 bg-slate-50/50 border border-slate-200 rounded p-2 pl-7 focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none resize-none transition-all placeholder:text-slate-300"
                              rows={2}
                              value={item.user_instruction || ''}
                              onChange={(e) => updateOutlineItem(index, 'user_instruction', e.target.value)}
                            />
                        </div>
                      </div>

                      {/* Remove Button */}
                      <button 
                        onClick={() => removeOutlineItem(index)}
                        className="self-start text-slate-300 hover:text-red-500 p-2 transition-colors"
                        title="Remove Slide"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                  
                  {/* Add Slide Button */}
                  <div className="p-4">
                    <button 
                      onClick={addSlide} 
                      className="w-full py-3 border-2 border-dashed border-slate-200 rounded-lg text-slate-400 hover:border-blue-400 hover:text-blue-500 hover:bg-blue-50/30 font-medium text-sm transition-all flex items-center justify-center gap-2"
                    >
                      <Plus size={16} /> Add New Slide
                    </button>
                  </div>
                </div>
             </div>

             <div className="flex justify-end gap-3 pt-4">
                <button 
                  onClick={() => setStep(AppStep.INPUT)}
                  className="px-6 py-3 rounded-lg border border-slate-300 text-slate-600 font-medium hover:bg-slate-50 transition-colors"
                >
                  Discard
                </button>
                <button 
                  onClick={handleGenerateDetails}
                  disabled={isLoading}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white px-8 py-3 rounded-lg font-medium flex items-center gap-2 shadow-lg shadow-indigo-600/20 transition-all"
                >
                  {isLoading ? <Loader2 className="animate-spin" /> : <Presentation size={18} />}
                  Generate Slide Content
                </button>
             </div>
          </div>
        )}

        {/* STEP 2.5: GENERATING DETAILS (LOADING STATE) */}
        {step === AppStep.GENERATING_DETAILS && (
          <div className="flex flex-col items-center justify-center py-20 text-center animate-pulse">
            <div className="relative mb-8">
              <div className="absolute inset-0 bg-blue-500 blur-2xl opacity-20 rounded-full"></div>
              <Loader2 className="w-16 h-16 text-blue-600 animate-spin relative z-10" />
            </div>
            <h2 className="text-2xl font-bold text-slate-800 mb-2">Architecting Presentation</h2>
            <p className="text-slate-500 max-w-md mx-auto">
              Gemini 3 Pro is analyzing your content, drafting bullet points, selecting chart types, and writing image prompts for {outlineData?.outline.length} slides...
            </p>
          </div>
        )}

        {/* STEP 3: PREVIEW */}
        {step === AppStep.PREVIEW && deckData && (
          <div className="space-y-8">
             <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
                    <CheckCircle2 className="text-green-500" />
                    Generation Complete
                  </h2>
                  <p className="text-slate-500">Review your deck below. Customize slides individually if needed.</p>
                </div>
                <div className="flex gap-3">
                   <button 
                    onClick={() => setStep(AppStep.INPUT)}
                    className="flex items-center gap-2 px-4 py-2 border border-slate-300 rounded-lg text-slate-600 hover:bg-slate-50 text-sm font-medium"
                   >
                     <RefreshCw size={16} /> New Deck
                   </button>
                   <button 
                    onClick={handleExportPPT}
                    className="flex items-center gap-2 px-6 py-2 bg-gradient-to-r from-orange-600 to-red-600 text-white rounded-lg hover:from-orange-700 hover:to-red-700 transition-all font-medium text-sm shadow-lg shadow-orange-500/20"
                   >
                     <Download size={16} /> Export PPT
                   </button>
                </div>
             </div>

             <div className="grid grid-cols-1 gap-8">
                {deckData.slides.map((slide) => (
                  <SlidePreview 
                    key={slide.slide_no} 
                    slide={slide} 
                    totalSlides={deckData.slides.length} 
                    onRefine={handleRefineSlide}
                  />
                ))}
             </div>
          </div>
        )}

      </main>
    </div>
  );
};

export default App;