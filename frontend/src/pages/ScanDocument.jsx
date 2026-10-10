import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { Camera, ScanLine, Check, ArrowRight, AlertCircle, Loader2, X, Eye, RotateCcw, Save, FileText, Upload, Wifi, WifiOff } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Camera as CapacitorCamera, CameraResultType, CameraSource } from '@capacitor/camera';
import { scanApi, templateApi } from '../api';
import { useLanguage } from '../contexts/LanguageContext';
import { useNetwork } from '../contexts/NetworkContext';
import Cropper from 'react-cropper';
import 'cropperjs/dist/cropper.css';
import * as pdfjsLib from 'pdfjs-dist';

// Use cloudflare worker for pdfjs to avoid build issues
pdfjsLib.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.js`;

const ScanDocument = () => {
  const { t } = useLanguage();
  const { isOnline } = useNetwork();
  const [isScanning, setIsScanning] = useState(false);
  const [scanComplete, setScanComplete] = useState(false);
  const [capturedImage, setCapturedImage] = useState(null);
  const [scanResult, setScanResult] = useState(null);
  const [error, setError] = useState(null);
  const [fallbackMessage, setFallbackMessage] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [isCropping, setIsCropping] = useState(false);
  const [scanElapsed, setScanElapsed] = useState(0);
  const [templates, setTemplates] = useState([]);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [isTemplateView, setIsTemplateView] = useState(false);
  const scanTimerRef = useRef(null);
  const cropperRef = useRef(null);
  const fileInputRef = useRef(null);
  const navigate = useNavigate();

  // Elapsed-time counter while scanning
  useEffect(() => {
    if (isScanning) {
      setScanElapsed(0);
      scanTimerRef.current = setInterval(() => {
        setScanElapsed(prev => prev + 1);
      }, 1000);
    } else {
      clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    return () => clearInterval(scanTimerRef.current);
  }, [isScanning]);

  // Load templates and restore active scanResult on mount
  useEffect(() => {
    loadTemplates();
    try {
      const saved = sessionStorage.getItem('scanResult');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && (parsed.field_details?.length || parsed.detected_fields?.length || parsed.raw_text)) {
          setScanResult(parsed);
          setScanComplete(true);
        }
      }
    } catch (e) {
      console.error("Failed to restore saved scanResult in ScanDocument:", e);
    }
  }, []);

  const loadTemplates = async () => {
    try {
      const data = await templateApi.getAll();
      setTemplates(data || []);
    } catch (err) {
      console.error("Failed to load templates:", err);
    }
  };

  const handleSaveTemplate = async () => {
    if (!scanResult || !scanResult.field_details) return;
    
    const title = prompt(t('scan.template_name') || "Enter Template Name (e.g. Customer Form)");
    if (!title) return;

    setSavingTemplate(true);
    try {
      const fieldNames = scanResult.field_details.map(f => {
         const labelStr = [f.field_label_en, f.field_label_si, f.field_label_ta].filter(Boolean).join(" / ");
         return ((f.field_number || "") + " " + labelStr).trim() || "Field";
      });
      await templateApi.create(title, fieldNames);
      await loadTemplates();
      alert("Template Saved!");
    } catch (err) {
      alert("Failed to save template: " + err.message);
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleUseTemplate = (template) => {
    // Create a mock scan result with the template fields
    const mockResult = {
      success: true,
      field_count: template.fields.length,
      raw_text: template.fields.join('\n'),
      detected_fields: template.fields,
      field_details: template.fields.map(f => ({ 
        field_number: "",
        field_label_en: f,
        field_label_si: "",
        field_label_ta: "",
        field_value: "",
        confidence: 1.0, 
        script: 'unknown', 
        bbox: null 
      }))
    };
    
    sessionStorage.setItem('scanResult', JSON.stringify(mockResult));
    setScanResult(mockResult);
    setIsTemplateView(true);
    setShowModal(true);
  };

  const handleCaptureClick = async () => {
    setError(null);
    setFallbackMessage(null);
    setScanComplete(false);
    setScanResult(null);
    setIsTemplateView(false);
    try {
      const image = await CapacitorCamera.getPhoto({
        quality: 90,
        allowEditing: true, // Native editing if supported
        resultType: CameraResultType.DataUrl,
        source: CameraSource.Camera,
      });

      if (image.dataUrl) {
        setCapturedImage(image.dataUrl);
        setIsCropping(true); // Open the web cropper
      }
    } catch (err) {
      if (err.message?.includes('cancelled') || err.message?.includes('User cancelled')) {
        return; // User cancelled camera — no error needed
      }
      setError(err.message || t('home.error_backend'));
      console.error('Camera error:', err);
    }
  };

  const handleFileUpload = async (event) => {
    const file = event.target.files[0];
    if (!file) return;

    setError(null);
    setFallbackMessage(null);
    setScanComplete(false);
    setScanResult(null);
    setIsTemplateView(false);

    try {
      if (file.type === 'application/pdf') {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        
        let pageNum = 1;
        if (pdf.numPages > 1) {
            const userInput = window.prompt(`This PDF has ${pdf.numPages} pages. Which page would you like to scan? (1-${pdf.numPages})`, "1");
            if (!userInput) return; // cancelled
            pageNum = parseInt(userInput, 10);
            if (isNaN(pageNum) || pageNum < 1 || pageNum > pdf.numPages) {
                pageNum = 1;
            }
        }
        
        const page = await pdf.getPage(pageNum);
        const viewport = page.getViewport({ scale: 2.0 }); // Render at 2x resolution for better OCR
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        canvas.height = viewport.height;
        canvas.width = viewport.width;
        
        await page.render({ canvasContext: context, viewport: viewport }).promise;
        const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
        setCapturedImage(dataUrl);
        setIsCropping(true);
      } else {
        const reader = new FileReader();
        reader.onload = (e) => {
          setCapturedImage(e.target.result);
          setIsCropping(true);
        };
        reader.readAsDataURL(file);
      }
    } catch (err) {
      setError("Failed to load file: " + err.message);
      console.error(err);
    }
    event.target.value = null;
  };

  const handleCropConfirm = async () => {
    const cropper = cropperRef.current?.cropper;
    if (!cropper) return;
    
    // Get cropped canvas as data URL, resized to max 1600px for faster upload
    const croppedDataUrl = cropper.getCroppedCanvas({
      maxWidth: 1600,
      maxHeight: 1600
    }).toDataURL("image/jpeg", 0.85);
    setCapturedImage(croppedDataUrl);
    setIsCropping(false);
    setIsScanning(true);
    
    try {
      const res = await fetch(croppedDataUrl);
      const blob = await res.blob();

      const engine = isOnline ? 'gemini' : 'surya';
      let result;
      
      try {
        result = await scanApi.analyze(blob, 'capture.jpg', engine);
        if (engine === 'gemini' && result?.error) {
          throw new Error(result.error);
        }
      } catch (apiErr) {
        if (engine === 'gemini') {
          console.warn("Cloud OCR failed, falling back to local OCR:", apiErr);
          setFallbackMessage("Cloud OCR failed or timed out. Falling back to local offline mode...");
          setScanElapsed(0);
          result = await scanApi.analyze(blob, 'capture.jpg', 'surya');
        } else {
          throw apiErr;
        }
      }

      setScanResult(result);
      setIsScanning(false);
      setScanComplete(true);
      sessionStorage.setItem('scanResult', JSON.stringify(result));
    } catch (err) {
      setIsScanning(false);
      setError(err.message || t('home.error_backend'));
      console.error('OCR error:', err);
    }
  };

  const handleCropCancel = () => {
    setIsCropping(false);
    setCapturedImage(null);
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 1.05 }}
      transition={{ duration: 0.3 }}
      style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: '0.75rem', overflowY: 'auto', paddingBottom: '1rem' }}
    >
      {/* Page Title & Status */}
      <div style={{ display: 'flex', flexDirection: 'column', padding: '0 0.25rem' }}>
        <h2 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--primary)', margin: '0 0 0.5rem 0' }}>
          {t('nav.scan')}
        </h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {isOnline ? (
            <Wifi size={14} color="var(--success)" strokeWidth={2.5} />
          ) : (
            <WifiOff size={14} color="var(--warning)" strokeWidth={2.5} />
          )}
          <span style={{ fontSize: '0.75rem', color: isOnline ? 'var(--success)' : 'var(--warning)', fontWeight: 600 }}>
            {isOnline ? t('status.online') : t('status.offline')}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px', paddingLeft: '20px' }}>
          <span style={{ width: '4px', height: '4px', borderRadius: '50%', background: 'var(--primary)' }}></span>
          <span style={{ fontSize: '0.75rem', color: 'var(--primary)', fontWeight: 500 }}>
            {isOnline ? 'Cloud OCR (Gemini)' : 'Local OCR (Offline Mode)'}
          </span>
        </div>
      </div>

      {/* Instruction Card */}
      <div style={{
        background: 'var(--bg-glass)',
        border: 'var(--glass-border)',
        borderRadius: 'var(--radius-lg)',
        padding: '1rem',
        display: 'flex',
        alignItems: 'flex-start',
        gap: '1rem',
        boxShadow: 'var(--shadow-sm)'
      }}>
        <div style={{
          width: '2.5rem', height: '2.5rem', borderRadius: '50%', background: 'color-mix(in srgb, var(--primary) 15%, transparent)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary)', flexShrink: 0
        }}>
          <FileText size={20} strokeWidth={2} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
          <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--primary)', fontWeight: 600, lineHeight: '1.4' }}>
            ලේඛනයේ කඩදාසි රාමුවක් තුළ තබා, ස්වයංක්‍රීයව ලේඛනය පරිලෝකනය කරන්න.
          </p>
          <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)', lineHeight: '1.4' }}>
            Align the paper document within the frame to detect layout fields automatically.
          </p>
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <div className="glass-panel" style={{
          padding: '0.75rem 1rem', border: '1px solid var(--danger)',
          background: 'color-mix(in srgb, var(--error) 10%, transparent)',
          display: 'flex', alignItems: 'center', gap: '0.5rem',
          color: 'var(--danger)', fontSize: '0.875rem', flexWrap: 'wrap'
        }}>
          <AlertCircle size={16} aria-hidden="true" /> {error}
          <button 
            onClick={handleCaptureClick}
            style={{ 
              marginLeft: 'auto', background: 'color-mix(in srgb, var(--error) 15%, transparent)',
              border: '1px solid var(--danger)', borderRadius: 'var(--radius-md)',
              padding: '0.3rem 0.75rem', color: 'var(--danger)', fontSize: '0.75rem',
              cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.3rem'
            }}
          >
            <RotateCcw size={14} /> {t('scan.retry')}
          </button>
        </div>
      )}

      {/* Fallback Message */}
      {fallbackMessage && (
        <div className="glass-panel" style={{
          padding: '0.75rem 1rem', border: '1px solid var(--warning)',
          background: 'color-mix(in srgb, var(--warning) 10%, transparent)',
          display: 'flex', alignItems: 'center', gap: '0.5rem',
          color: 'var(--warning)', fontSize: '0.875rem', flexWrap: 'wrap'
        }}>
          <AlertCircle size={16} aria-hidden="true" /> {fallbackMessage}
        </div>
      )}

      {/* Camera Viewfinder */}
      <div style={{
        flex: 1, position: 'relative', borderRadius: 'var(--radius-xl)',
        overflow: 'hidden',
        background: 'var(--bg-glass)',
        border: 'var(--glass-border)',
        boxShadow: 'var(--shadow-md)',
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        minHeight: '280px'
      }}>
        {/* Frame Corners (thick blue) */}
        <div style={{ position: 'absolute', top: 20, left: 20, width: 30, height: 30, borderTop: '4px solid var(--primary)', borderLeft: '4px solid var(--primary)', borderRadius: '8px 0 0 0', zIndex: 5 }} />
        <div style={{ position: 'absolute', top: 20, right: 20, width: 30, height: 30, borderTop: '4px solid var(--primary)', borderRight: '4px solid var(--primary)', borderRadius: '0 8px 0 0', zIndex: 5 }} />
        <div style={{ position: 'absolute', bottom: 20, left: 20, width: 30, height: 30, borderBottom: '4px solid var(--primary)', borderLeft: '4px solid var(--primary)', borderRadius: '0 0 0 8px', zIndex: 5 }} />
        <div style={{ position: 'absolute', bottom: 20, right: 20, width: 30, height: 30, borderBottom: '4px solid var(--primary)', borderRight: '4px solid var(--primary)', borderRadius: '0 0 8px 0', zIndex: 5 }} />

        {capturedImage && (
          <img src={capturedImage} alt="Captured Document"
            style={{ width: '100%', height: '100%', objectFit: 'cover', position: 'absolute', top: 0, left: 0, opacity: 0.6 }} />
        )}

        {isScanning && (
          <motion.div
            initial={{ top: 0 }}
            animate={{ top: '100%' }}
            transition={{ duration: 1.5, repeat: Infinity, repeatType: 'reverse' }}
            style={{ position: 'absolute', left: 0, right: 0, height: '2px', background: 'var(--primary)', boxShadow: '0 0 15px var(--primary)', zIndex: 10 }}
          />
        )}

        {!capturedImage && !scanComplete && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', zIndex: 1, padding: '2rem' }}>
            <div style={{ position: 'relative', marginBottom: '1.5rem' }}>
              {/* Glow behind icon */}
              <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: '80px', height: '80px', background: 'rgba(219, 234, 254, 0.8)', borderRadius: '50%', filter: 'blur(15px)' }}></div>
              <ScanLine size={64} color="var(--primary)" strokeWidth={1} style={{ position: 'relative' }} />
            </div>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--on-surface)', margin: '0 0 0.25rem 0' }}>Align Document</h3>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: 0 }}>Place the document inside the frame</p>
          </div>
        )}

        {scanComplete && (
          <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }}
            style={{ background: 'color-mix(in srgb, var(--success) 20%, transparent)', padding: '1rem', borderRadius: '50%', color: 'var(--success)', backdropFilter: 'blur(10px)', zIndex: 5 }}>
            <Check size={48} />
          </motion.div>
        )}
      </div>

      {/* Action Area */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        {!scanComplete ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <button className="btn-primary" onClick={handleCaptureClick} disabled={isScanning} style={{ 
                flex: 1, padding: '1rem 0.5rem', borderRadius: 'var(--radius-pill)',
                boxShadow: '0 4px 12px rgba(31, 78, 121, 0.25)', border: 'none'
              }}>
                {isScanning
                  ? <><Loader2 size={20} className="animate-spin" /> {scanElapsed > 5 ? `${t('scan.analyzing')} (${scanElapsed}s)` : t('scan.analyzing')}</>
                  : <><Camera size={20} /> {t('scan.capture')}</>
                }
              </button>
              
              <button 
                onClick={() => fileInputRef.current?.click()} 
                disabled={isScanning}
                style={{ 
                  flex: 1, 
                  background: 'transparent', 
                  border: '2px solid var(--primary)', 
                  color: 'var(--primary)', 
                  borderRadius: 'var(--radius-pill)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
                  cursor: isScanning ? 'not-allowed' : 'pointer',
                  fontWeight: '600', padding: '1rem 0.5rem', minHeight: '48px',
                  boxShadow: '0 2px 8px rgba(31, 78, 121, 0.05)'
                }}
              >
                <Upload size={20} strokeWidth={2.5} /> Upload
              </button>
            </div>
            
            {/* Info Box */}
            <div style={{
              background: 'color-mix(in srgb, var(--primary) 10%, transparent)',
              borderRadius: 'var(--radius-md)',
              padding: '1rem',
              display: 'flex',
              gap: '0.75rem',
              alignItems: 'flex-start'
            }}>
              <div style={{ width: '1.25rem', height: '1.25rem', borderRadius: '50%', background: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--on-primary)', flexShrink: 0, marginTop: '2px' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 'bold' }}>i</span>
              </div>
              <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--on-surface)', lineHeight: '1.5' }}>
                වැදගත්: පරිලෝකනය කරන ලද ලේඛන ඔබේ උපාංගයේ සුරක්ෂිතව ගබඩා වන අතර පිටතට යවනු නොලැබේ.
              </p>
            </div>

            <input 
              type="file" 
              ref={fileInputRef} 
              hidden 
              accept="image/png, image/jpeg, image/jpg, application/pdf" 
              onChange={handleFileUpload} 
            />
          </div>
        ) : (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
            style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div 
              className="glass-panel" 
              onClick={() => setShowModal(true)}
              style={{ padding: '1rem', borderLeft: '3px solid var(--success)', cursor: 'pointer', position: 'relative' }}
            >
              <div style={{ position: 'absolute', top: '1rem', right: '1rem', color: 'var(--text-muted)' }}>
                <Eye size={20} />
              </div>
              <h4 style={{ fontSize: '0.9rem', marginBottom: '0.25rem' }}>{t('scan.layout_detected')}</h4>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', paddingRight: '2rem' }}>
                {scanResult?.error 
                  ? `${t('scan.ocr_error')}: ${scanResult.error}.`
                  : scanResult?.field_count > 0
                    ? t('scan.fields_found').replace('{count}', scanResult.field_count)
                    : t('scan.form_scanned')}
              </p>
              {scanResult?.detected_fields?.length > 0 && (
                <div style={{ marginTop: '0.5rem', display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
                  {scanResult.detected_fields.slice(0, 6).map((f, i) => (
                    <span key={i} style={{
                      fontSize: '0.65rem', padding: '0.15rem 0.5rem',
                      background: 'rgba(69,162,158,0.1)', borderRadius: 'var(--radius-pill)',
                      color: 'var(--primary)', border: '1px solid rgba(69,162,158,0.3)'
                    }}>{f}</span>
                  ))}
                </div>
              )}
            </div>
            <button className="btn-primary" onClick={() => {
              sessionStorage.removeItem('formResetNeeded');
              navigate('/voice');
            }}>
              {t('scan.start_voice')} <ArrowRight size={20} />
            </button>
          </motion.div>
        )}
      </div>

      {/* Saved Templates Section */}
      {!scanComplete && templates.length > 0 && (
        <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <h4 style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>Saved Form Templates</h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {templates.map(template => (
              <div 
                key={template.id} 
                className="glass-panel"
                onClick={() => handleUseTemplate(template)}
                style={{ 
                  padding: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  cursor: 'pointer', borderLeft: '3px solid var(--primary)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <div style={{ background: 'rgba(69,162,158,0.1)', padding: '0.5rem', borderRadius: '50%', color: 'var(--primary)' }}>
                    <FileText size={18} />
                  </div>
                  <div>
                    <div style={{ fontWeight: '500', fontSize: '0.9rem' }}>{template.title}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{template.fields.length} Fields</div>
                  </div>
                </div>
                <div style={{ padding: '0.5rem', background: 'rgba(255,255,255,0.05)', borderRadius: '50%', color: 'var(--text-main)' }}>
                  <ArrowRight size={16} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Image / Template View Modal */}
      {showModal && (capturedImage || isTemplateView) && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(10px)',
          zIndex: 100, display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', padding: '1rem'
        }}>
          <button 
            onClick={() => { setShowModal(false); setIsTemplateView(false); }}
            style={{ position: 'absolute', top: '2rem', right: '1.5rem', background: 'var(--bg-glass)', border: 'var(--glass-border)', borderRadius: '50%', padding: '0.5rem', color: 'var(--text-main)' }}
          >
            <X size={24} />
          </button>
          
          <div style={{ display: 'flex', flexDirection: 'column', width: '100%', maxWidth: '500px', height: '100%', padding: '1rem', overflowY: 'auto' }}>
            {capturedImage ? (
              <motion.img 
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                src={capturedImage} 
                alt="Scanned Form" 
                style={{ width: '100%', maxHeight: '45vh', objectFit: 'contain', borderRadius: 'var(--radius-lg)', border: '1px solid rgba(255,255,255,0.1)' }} 
              />
            ) : (
              <div style={{ width: '100%', padding: '2rem', textAlign: 'center', background: 'var(--bg-surface)', borderRadius: 'var(--radius-lg)', border: '1px solid rgba(255,255,255,0.1)' }}>
                <FileText size={48} color="var(--primary)" style={{ margin: '0 auto', marginBottom: '1rem' }} />
                <h3 style={{ margin: 0, fontSize: '1.2rem' }}>Form Template</h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '0.5rem' }}>Review the fields below before filling.</p>
              </div>
            )}
            
            <div style={{ marginTop: '1rem', flex: 1, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {scanResult?.engine !== 'gemini' && !isTemplateView && (
                <div style={{
                  background: 'rgba(255, 193, 7, 0.1)', border: '1px solid rgba(255, 193, 7, 0.4)',
                  borderRadius: 'var(--radius-md)', padding: '0.75rem', marginBottom: '0.5rem',
                  display: 'flex', gap: '0.5rem', alignItems: 'flex-start', color: 'var(--warning)',
                  fontSize: '0.8rem', lineHeight: '1.4'
                }}>
                  <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                  <span>නොබැඳි මාදිලිය - නිරවද්‍යතාවය අඩුවිය හැක, කරුණාකර සියලුම ක්ෂේත්‍ර ප්‍රවේශමෙන් පරීක්ෂා කරන්න.</span>
                </div>
              )}
              <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{t('scan.detected_text')} (Review & Edit)</label>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', flex: 1, overflowY: 'auto' }}>
                {scanResult?.field_details?.length > 0 ? (
                  scanResult.field_details.map((field, idx) => {
                    const labelStr = [field.field_label_en, field.field_label_si, field.field_label_ta].filter(Boolean).join(" / ");
                    const title = (field.field_number || "") + " " + labelStr;
                    return (
                      <div key={idx} style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: '0.25rem', marginBottom: '0.5rem' }}>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between' }}>
                          <span>{title || `Field ${idx + 1}`}</span>
                        </div>
                        <div style={{ position: 'relative' }}>
                          <input 
                            type="text"
                            value={field.field_value || ''}
                            onChange={(e) => {
                              const newFields = [...scanResult.field_details];
                              newFields[idx] = { ...newFields[idx], field_value: e.target.value };
                              const newRawText = newFields.map(f => `${f.field_number} ${f.field_label_si} ${f.field_value}`).join('\n');
                              const updatedResult = { ...scanResult, field_details: newFields, raw_text: newRawText };
                              setScanResult(updatedResult);
                              sessionStorage.setItem('scanResult', JSON.stringify(updatedResult));
                            }}
                            style={{
                              width: '100%',
                              background: 'var(--bg-surface)', 
                              color: 'var(--text-main)',
                              border: field.confidence < 0.6 ? '1px solid var(--warning)' : '1px solid rgba(255,255,255,0.2)',
                              borderRadius: 'var(--radius-md)', 
                              padding: '0.75rem',
                              paddingRight: field.confidence < 0.6 ? '4rem' : '2.5rem',
                              fontSize: '0.9rem',
                            }}
                            placeholder="Enter value..."
                          />
                          {field.confidence < 0.6 && (
                            <div style={{ position: 'absolute', right: '2.5rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--warning)', pointerEvents: 'none' }} title="Low confidence OCR">
                              <AlertCircle size={16} />
                            </div>
                          )}
                          {field.field_value && (
                            <button
                              type="button"
                              onClick={() => {
                                const newFields = [...scanResult.field_details];
                                newFields[idx] = { ...newFields[idx], field_value: '' };
                                const newRawText = newFields.map(f => `${f.field_number} ${f.field_label_si} ${f.field_value}`).join('\n');
                                const updatedResult = { ...scanResult, field_details: newFields, raw_text: newRawText };
                                setScanResult(updatedResult);
                                sessionStorage.setItem('scanResult', JSON.stringify(updatedResult));
                              }}
                              style={{
                                position: 'absolute', right: '0.5rem', top: '50%', transform: 'translateY(-50%)',
                                background: 'rgba(255,255,255,0.1)', border: 'none', borderRadius: '50%',
                                color: 'var(--text-muted)', width: '24px', height: '24px', display: 'flex',
                                alignItems: 'center', justifyContent: 'center', cursor: 'pointer'
                              }}
                              title="Clear field"
                            >
                              <X size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <textarea 
                    value={scanResult?.raw_text || ''}
                    onChange={(e) => {
                      const updatedResult = { ...scanResult, raw_text: e.target.value };
                      setScanResult(updatedResult);
                      sessionStorage.setItem('scanResult', JSON.stringify(updatedResult));
                    }}
                    placeholder={t('scan.no_text')}
                    style={{
                      width: '100%', flex: 1, minHeight: '150px',
                      background: 'var(--bg-surface)', color: 'var(--text-main)',
                      border: '1px solid rgba(255,255,255,0.2)',
                      borderRadius: 'var(--radius-md)', padding: '0.75rem',
                      fontSize: '0.9rem', fontFamily: 'monospace', resize: 'vertical'
                    }}
                  />
                )}
              </div>
              
              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
                {!isTemplateView && (
                  <button 
                    className="btn-secondary" 
                    onClick={handleSaveTemplate}
                    disabled={savingTemplate || !scanResult?.field_details?.length}
                    style={{ flex: 1, padding: '0.75rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}
                  >
                    {savingTemplate ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
                    Save as Template
                  </button>
                )}
                <button 
                  className="btn-primary" 
                  onClick={() => {
                    sessionStorage.removeItem('formResetNeeded');
                    navigate('/voice');
                  }}
                  style={{ flex: 1, padding: '0.75rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}
                >
                  Fill Form <ArrowRight size={18} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cropping View Modal */}
      {isCropping && capturedImage && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: '#000', zIndex: 200, display: 'flex', flexDirection: 'column'
        }}>
          <div style={{
            padding: '1rem', display: 'flex', justifyContent: 'space-between',
            alignItems: 'center', background: 'rgba(0,0,0,0.8)'
          }}>
            <button onClick={handleCropCancel} style={{ color: 'var(--text-main)', background: 'none', border: 'none', fontSize: '1rem', cursor: 'pointer' }}>Cancel</button>
            <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#fff' }}>Crop & Rotate</h3>
            <button onClick={handleCropConfirm} style={{ color: 'var(--primary)', background: 'none', border: 'none', fontWeight: 'bold', fontSize: '1rem', cursor: 'pointer' }}>Done</button>
          </div>
          
          <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
            <Cropper
              src={capturedImage}
              style={{ height: '100%', width: '100%' }}
              initialAspectRatio={NaN}
              guides={true}
              ref={cropperRef}
              viewMode={1}
              dragMode="move"
              background={false}
              autoCropArea={0.9}
              responsive={true}
              checkOrientation={false}
            />
          </div>

          <div style={{
            padding: '1.5rem 1rem', display: 'flex', justifyContent: 'center', gap: '2rem',
            background: 'rgba(0,0,0,0.8)'
          }}>
            <button 
              onClick={() => cropperRef.current?.cropper.rotate(-90)}
              style={{ background: 'var(--bg-surface)', padding: '0.75rem', borderRadius: '50%', color: 'var(--text-main)', border: '1px solid rgba(255,255,255,0.2)' }}
            >
              <RotateCcw size={24} />
            </button>
            <button 
              onClick={() => cropperRef.current?.cropper.rotate(90)}
              style={{ background: 'var(--bg-surface)', padding: '0.75rem', borderRadius: '50%', color: 'var(--text-main)', border: '1px solid rgba(255,255,255,0.2)', transform: 'scaleX(-1)' }}
            >
              <RotateCcw size={24} />
            </button>
          </div>
        </div>
      )}
    </motion.div>
  );
};

export default ScanDocument;
