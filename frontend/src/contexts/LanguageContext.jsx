import React, { createContext, useContext, useState, useEffect } from 'react';

const translations = {
  en: {
    'nav.dashboard': 'Dashboard',
    'nav.scan': 'Scan',
    'nav.voice': 'Voice Entry',
    'nav.review': 'Records',
    'nav.settings': 'Settings',
    'status.online': 'Online - Cloud Sync Active',
    'status.offline': 'Offline - Local Mode',
    'status.syncing': 'Syncing with Cloud...',
    'status.offline_banner': 'Offline Mode: Data saved locally, will sync automatically when online',
    'header.default': 'GovTech Data',
    
    'home.voice_records': 'Voice Records',
    'home.forms_scanned': 'Forms Scanned',
    'home.start_survey': 'Start New Survey',
    'home.scan_or_voice': 'Scan form or start voice recording',
    'home.recent_entries': 'Recent Entries',
    'home.view_all': 'View All',
    'home.no_records_title': 'No records yet!',
    'home.no_records_desc': 'Start a new survey to begin collecting data.',
    'home.start_btn': 'Start Survey',
    'home.greeting': 'Good Afternoon,',
    'home.welcome': 'Welcome to the Government Service Portal',
    'home.error_backend': 'Cannot connect to backend. Make sure the server is running.',
    'home.synced': 'SYNCED',
    'home.pending': 'PENDING',

    'scan.instruction': 'Align the paper document within the frame to detect layout fields automatically.',
    'scan.retry': 'Retry',
    'scan.analyzing': 'Analyzing via OCR...',
    'scan.capture': 'Capture Form',
    'scan.layout_detected': 'Layout Detected',
    'scan.ocr_error': 'Could not run OCR',
    'scan.fields_found': 'Identified input fields. Tap to view image.',
    'scan.form_scanned': 'Form scanned. Tap to view image.',
    'scan.start_voice': 'Start Voice Entry',
    'scan.detected_text': 'Detected Text (Editable):',
    'scan.no_text': 'No text was detected from the scanned image. Try capturing a clearer photo...',

    'voice.instruction': 'Speak clearly. The system will transcribe and formalize the data in real-time.',
    'voice.tap_start': 'Tap to Start',
    'voice.tap_stop': 'Tap to Stop',
    'voice.recording': 'Recording...',
    'voice.processing': 'Processing Audio...',
    'voice.transcript': 'Live Transcript',
    'voice.no_transcript': 'Waiting for speech...',
    'voice.extracted': 'Extracted Data',
    'voice.save': 'Save Entry',
    'voice.saving': 'Saving...',

    'review.title': 'Data Review',
    'review.digital_form': 'Digital Form Review',
    'review.digital_form_desc': 'Review and edit voice-filled data before saving to database',
    'review.upload_db': 'Upload to Database',
    'review.uploading': 'Uploading to Database...',
    'review.upload_success': 'Form successfully saved to database!',
    'review.discard': 'Discard Form',
    'review.all_saved': 'Saved Records',
    'review.all_saved_desc': 'View and manage all previously submitted forms and records.',
    'review.view_full_form': 'View Form Details',
    'review.hide_full_form': 'Hide Form Details',
    'review.fields_completed': 'Fields Completed',
    'voice.edit_detected': 'Edit Detected Value',
    'voice.all_fields': 'All Form Fields',
    'voice.review_form': 'Review & Upload Form',
    'voice.next_field': 'Next Field',
    'review.raw': 'Raw Transcript',
    'review.no_raw': 'No transcript found. Go back and record audio first.',
    'review.formalized': 'Formalized Data',
    'review.no_formalized': 'No formalized data available.',
    'review.save': 'Save Record',
    'review.saving': 'Saving...',
    'settings.title': 'Settings',
    'settings.desc': 'Manage your preferences and application data.',
    'settings.preferences': 'Preferences',
    'settings.lang': 'Language',
    'settings.lang_desc': 'Application display language',
    'settings.theme': 'Theme',
    'settings.theme_desc': 'Dark or Light mode',
    'settings.light': 'Enable Light Mode',
    'settings.dark': 'Enable Dark Mode',
    'settings.data': 'Data & Synchronization',
    'settings.cloud': 'Cloud Synchronization',
    'settings.cloud_desc': 'Backup records to central server automatically',
    'settings.local': 'Local Storage',
    'settings.clear': 'Clear Application Data',
    'settings.clear_desc': 'Remove all local records and settings',
    'settings.clear_btn': 'Clear Data',
    'settings.clearing': 'Clearing...',
    'settings.sys': 'System Information',
    'settings.privacy': 'Privacy Policy',
    'settings.about': 'About Katahanda'
  },
  si: {
    'nav.dashboard': 'මුල් පිටුව',
    'nav.scan': 'ස්කෑන්',
    'nav.voice': 'හඬ ආදානය',
    'nav.review': 'වාර්තා',
    'nav.settings': 'සැකසුම්',
    'status.online': 'මාර්ගගතයි - ක්ලවුඩ් සක්‍රියයි',
    'status.offline': 'නොබැඳි - දේශීය මාදිලිය',
    'status.syncing': 'ක්ලවුඩ් සමඟ සමමුහුර්ත වෙමින් පවතී...',
    'status.offline_banner': 'නොබැඳි මාදිලිය: දත්ත දේශීයව සුරකින අතර සම්බන්ධ වූ පසු සමමුහුර්ත වේ',
    'header.default': 'GovTech දත්ත',
    
    'home.voice_records': 'කටහඬ වාර්තා',
    'home.forms_scanned': 'ස්කෑන් කළ පෝරම',
    'home.start_survey': 'නව සමීක්ෂණයක් අරඹන්න',
    'home.scan_or_voice': 'පෝරමය ස්කෑන් කරන්න හෝ හඬ පටිගත කිරීම අරඹන්න',
    'home.recent_entries': 'මෑතකදී ඇතුළත් කළ දත්ත',
    'home.view_all': 'සියල්ල බලන්න',
    'home.no_records_title': 'තවමත් වාර්තා නැත!',
    'home.no_records_desc': 'දත්ත රැස් කිරීම සඳහා නව සමීක්ෂණයක් අරඹන්න.',
    'home.start_btn': 'සමීක්ෂණය අරඹන්න',
    'home.greeting': 'සුබ සන්ධ්‍යාවක්,',
    'home.welcome': 'රාජ්‍ය සේවා ද්වාරය වෙත සාදරයෙන් පිළිගනිමු',
    'home.error_backend': 'සේවාදායකය සමඟ සම්බන්ධ විය නොහැක.',
    'home.synced': 'සමමුහුර්තයි',
    'home.pending': 'පොරොත්තු',

    'scan.instruction': 'ස්වයංක්‍රීයව ලේඛන හඳුනා ගැනීමට රාමුව තුළ පෝරමය තබන්න.',
    'scan.retry': 'නැවත උත්සාහ කරන්න',
    'scan.analyzing': 'OCR මගින් විශ්ලේෂණය කරමින්...',
    'scan.capture': 'පෝරමය ඡායාරූප ගත කරන්න',
    'scan.layout_detected': 'ආකෘතිය හඳුනා ගැනුණි',
    'scan.ocr_error': 'OCR ක්‍රියාත්මක කළ නොහැක',
    'scan.fields_found': 'ඇතුළත් කිරීම් හඳුනා ගැනුණි. රූපය බැලීමට තට්ටු කරන්න.',
    'scan.form_scanned': 'පෝරමය ස්කෑන් කරන ලදී. රූපය බැලීමට තට්ටු කරන්න.',
    'scan.start_voice': 'කටහඬ ඇතුළත් කිරීම අරඹන්න',
    'scan.detected_text': 'හඳුනාගත් පෙළ (සංස්කරණය කළ හැක):',
    'scan.no_text': 'ස්කෑන් කළ රූපයෙන් පෙළක් හඳුනා ගත්තේ නැත. පැහැදිලි ඡායාරූපයක් ගැනීමට උත්සාහ කරන්න...',

    'voice.instruction': 'පැහැදිලිව කතා කරන්න. පද්ධතිය සජීවීව දත්ත ලබා ගනී.',
    'voice.tap_start': 'ආරම්භ කිරීමට තට්ටු කරන්න',
    'voice.tap_stop': 'නැවැත්වීමට තට්ටු කරන්න',
    'voice.recording': 'පටිගත වෙමින් පවතී...',
    'voice.processing': 'ශ්‍රව්‍ය විශ්ලේෂණය කරමින්...',
    'voice.transcript': 'සජීවී පිටපත',
    'voice.no_transcript': 'කතා කරන තුරු රැඳී සිටින්න...',
    'voice.extracted': 'උපුටා ගත් දත්ත',
    'voice.save': 'දත්ත සුරකින්න',
    'voice.saving': 'සුරකිමින්...',

    'review.title': 'දත්ත සමාලෝචනය',
    'review.digital_form': 'ඩිජිටල් පෝරම සමාලෝචනය',
    'review.digital_form_desc': 'දත්ත ගබඩාවට සුරැකීමට පෙර හඬින් පිරවූ දත්ත පරීක්ෂා කර සංස්කරණය කරන්න',
    'review.upload_db': 'දත්ත ගබඩාවට ඇතුළත් කරන්න',
    'review.uploading': 'දත්ත ගබඩාවට යවමින්...',
    'review.upload_success': 'පෝරමය සාර්ථකව දත්ත ගබඩාවට ඇතුළත් කරන ලදී!',
    'review.discard': 'පෝරමය ඉවත් කරන්න',
    'review.all_saved': 'සුරකින ලද වාර්තා',
    'review.all_saved_desc': 'පෙර සුරකින ලද සියලුම පෝරම සහ වාර්තා බලන්න.',
    'review.view_full_form': 'සම්පූර්ණ පෝරමය බලන්න',
    'review.hide_full_form': 'පෝරමය සඟවන්න',
    'review.fields_completed': 'සම්පූර්ණ කළ ක්ෂේත්‍ර',
    'voice.edit_detected': 'හඳුනාගත් අගය සංස්කරණය',
    'voice.all_fields': 'ෆෝරමයේ සියලුම ක්ෂේත්‍ර',
    'voice.review_form': 'පෝරමය සමාලෝචනය කර සුරකින්න',
    'voice.next_field': 'ඊළඟ ක්ෂේත්‍රය',
    'review.raw': 'මූලික පිටපත',
    'review.no_raw': 'මූලික පිටපතක් නොමැත. කරුණාකර පළමුව පටිගත කරන්න.',
    'review.formalized': 'විධිමත් කළ දත්ත',
    'review.no_formalized': 'විධිමත් කළ දත්ත නොමැත.',
    'review.save': 'වාර්තාව සුරකින්න',
    'review.saving': 'සුරකිමින්...',
    'settings.title': 'සැකසුම්',
    'settings.desc': 'ඔබගේ මනාප සහ යෙදුම් දත්ත කළමනාකරණය කරන්න.',
    'settings.preferences': 'මනාපයන්',
    'settings.lang': 'භාෂාව',
    'settings.lang_desc': 'යෙදුමේ දර්ශන භාෂාව',
    'settings.theme': 'තේමාව',
    'settings.theme_desc': 'අඳුරු හෝ ආලෝක මාදිලිය',
    'settings.light': 'ආලෝක මාදිලිය සක්‍රිය කරන්න',
    'settings.dark': 'අඳුරු මාදිලිය සක්‍රිය කරන්න',
    'settings.data': 'දත්ත සහ සමමුහුර්තකරණය',
    'settings.cloud': 'ක්ලවුඩ් සමමුහුර්තකරණය',
    'settings.cloud_desc': 'මධ්‍යම සේවාදායකයට ස්වයංක්‍රීයව දත්ත උපස්ථ කරන්න',
    'settings.local': 'දේශීය ගබඩාව',
    'settings.clear': 'යෙදුම් දත්ත මකන්න',
    'settings.clear_desc': 'සියලුම දේශීය වාර්තා සහ සැකසුම් මකා දමන්න',
    'settings.clear_btn': 'දත්ත මකන්න',
    'settings.clearing': 'මකා දැමෙමින්...',
    'settings.sys': 'පද්ධති තොරතුරු',
    'settings.privacy': 'පෞද්ගලිකත්ව ප්‍රතිපත්තිය',
    'settings.about': 'කටහඬ පිළිබඳව'
  }
};

const LanguageContext = createContext();

export const LanguageProvider = ({ children }) => {
  const [language, setLanguage] = useState(() => {
    const savedLang = localStorage.getItem('app-lang');
    return savedLang || 'en';
  });

  useEffect(() => {
    localStorage.setItem('app-lang', language);
    
    // Manage dynamic language class on the HTML root for global scaling
    if (language === 'si') {
      document.documentElement.classList.add('lang-si');
      document.documentElement.classList.remove('lang-en');
    } else {
      document.documentElement.classList.add('lang-en');
      document.documentElement.classList.remove('lang-si');
    }
  }, [language]);

  const toggleLanguage = () => {
    setLanguage(prev => prev === 'en' ? 'si' : 'en');
  };

  const t = (key) => {
    return translations[language][key] || translations['en'][key] || key;
  };

  return (
    <LanguageContext.Provider value={{ language, toggleLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => useContext(LanguageContext);
