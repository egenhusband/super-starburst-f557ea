  const TOTAL = 8;
  let current = 0;      // 0 = intro, 1~7 = 기금대출 슬라이드
  let loanType = null;  // 'fund' | 'bank'
  let latestIncomeProfile = null;
  // Keep the inputs that produced the visible result so edit mode cannot lose them.
  let latestFundInputSnapshot = null;
  let isFundEditMode = false;
  let pendingFundEditFeedback = false;
  let pendingRecentCalculation = null;
  const answers = { household: null, house: null, children: null, region: null, incomeType: 'salary', businessPeriod: null };
  // 신혼부부 '부부 중 1인 소득' 기준(8·13 대책) — 보금자리론·디딤돌 2026.10.19 신규 신청분부터
  const MARRIAGE_INCOME_POLICY_EFFECTIVE_DATE = '2026-10-19T00:00:00+09:00';
  let regionSelection = { province: '', city: '', detail: '', locationLabel: '', uncertain: false };

  const REGION_PROVINCES = [
    ['seoul', '서울특별시'], ['gyeonggi', '경기도'], ['incheon', '인천광역시'],
    ['busan', '부산광역시'], ['daegu', '대구광역시'], ['gwangju', '광주광역시'],
    ['daejeon', '대전광역시'], ['ulsan', '울산광역시'], ['sejong', '세종특별자치시'],
    ['gangwon', '강원특별자치도'], ['chungbuk', '충청북도'], ['chungnam', '충청남도'],
    ['jeonbuk', '전북특별자치도'], ['jeonnam', '전라남도'], ['gyeongbuk', '경상북도'],
    ['gyeongnam', '경상남도'], ['jeju', '제주특별자치도'],
  ];
  const GYEONGGI_CITIES = [
    '수원시', '성남시', '의정부시', '안양시', '부천시', '광명시', '평택시', '동두천시',
    '안산시', '고양시', '과천시', '구리시', '남양주시', '오산시', '시흥시', '군포시',
    '의왕시', '하남시', '용인시', '파주시', '이천시', '안성시', '김포시', '화성시',
    '광주시', '양주시', '포천시', '여주시', '연천군', '가평군', '양평군',
  ];
  const GYEONGGI_FULL_REGULATED = new Set(['과천시', '광명시', '성남시', '의왕시', '하남시', '구리시']);
  const GYEONGGI_MIXED_AREAS = {
    '수원시': {
      label: '구',
      options: [
        ['regulated', '영통구·장안구·팔달구'],
        ['metro', '권선구'],
      ],
    },
    '안양시': {
      label: '구',
      options: [
        ['regulated', '동안구'],
        ['metro', '만안구'],
      ],
    },
    '용인시': {
      label: '구',
      options: [
        ['regulated_suji', '수지구'],
        ['regulated_giheung', '기흥구'],
        ['metro_cheoin', '처인구'],
      ],
    },
    '화성시': {
      label: '세부 지역',
      options: [
        ['regulated_dongtan', '동탄구'],
        ['metro_elsewhere', '동탄구 외 지역'],
      ],
    },
  };

  function optionLabel(list, value) {
    return list.find(item => item[0] === value)?.[1] || '';
  }

  function setSelectOptions(select, placeholder, options) {
    if (!select) return;
    select.innerHTML = `<option value="">${placeholder}</option>`
      + options.map(([value, label]) => `<option value="${value}">${label}</option>`).join('');
  }

  function setRegionClassification(region, options = {}) {
    answers.region = region;
    regionSelection.uncertain = Boolean(options.uncertain);
    regionSelection.locationLabel = options.locationLabel || regionSelection.locationLabel;
    const result = document.getElementById('regionAutoResult');
    const title = document.getElementById('regionAutoResultTitle');
    const desc = document.getElementById('regionAutoResultDesc');
    if (result && title && desc) {
      const isRegulated = region === '규제지역';
      result.hidden = false;
      result.classList.toggle('is-regulated', isRegulated);
      title.textContent = isRegulated ? '🔴 규제지역' : region === '수도권' ? '수도권 (규제지역 외)' : '지방';
      const isNewLandPermitArea = (
        regionSelection.city === '구리시'
        || (regionSelection.city === '용인시' && regionSelection.detail === 'regulated_giheung')
        || (regionSelection.city === '화성시' && regionSelection.detail === 'regulated_dongtan')
      );
      desc.textContent = options.uncertain
        ? '세부 지역이 정해지지 않아 안전하게 규제지역 기준으로 계산해요.'
        : isNewLandPermitArea
          ? '규제지역이며 토지거래허가구역(2026.7.5~2027.12.31)이에요.'
          : `${regionSelection.locationLabel || '선택 지역'} 기준을 LTV 계산에 자동 반영해요.`;
    }
    updateNextBtn();
  }

  function resetRegionClassification() {
    answers.region = null;
    regionSelection.uncertain = false;
    const result = document.getElementById('regionAutoResult');
    if (result) {
      result.hidden = true;
      result.classList.remove('is-regulated');
    }
    updateNextBtn();
  }

  function handleRegionProvinceChange(value) {
    regionSelection = { province: value, city: '', detail: '', locationLabel: optionLabel(REGION_PROVINCES, value), uncertain: false };
    const cityField = document.getElementById('regionCityField');
    const detailField = document.getElementById('regionDetailField');
    const citySelect = document.getElementById('regionCitySelect');
    if (detailField) detailField.hidden = true;
    resetRegionClassification();
    if (!value) {
      if (cityField) cityField.hidden = true;
      return;
    }
    if (value === 'gyeonggi') {
      if (cityField) cityField.hidden = false;
      setSelectOptions(citySelect, '시·군을 선택해주세요', [
        ['__unknown__', '아직 시·군을 정하지 않았어요'],
        ...GYEONGGI_CITIES.map(city => [city, city]),
      ]);
      return;
    }
    if (cityField) cityField.hidden = true;
    if (value === 'seoul') setRegionClassification('규제지역', { locationLabel: regionSelection.locationLabel });
    else if (value === 'incheon') setRegionClassification('수도권', { locationLabel: regionSelection.locationLabel });
    else setRegionClassification('지방', { locationLabel: regionSelection.locationLabel });
  }

  function handleRegionCityChange(value) {
    regionSelection.city = value;
    regionSelection.detail = '';
    regionSelection.locationLabel = value && value !== '__unknown__' ? `경기도 ${value}` : '경기도';
    const detailField = document.getElementById('regionDetailField');
    const detailSelect = document.getElementById('regionDetailSelect');
    const detailLabel = document.getElementById('regionDetailLabel');
    resetRegionClassification();
    if (detailField) detailField.hidden = true;
    if (!value) return;
    if (value === '__unknown__') {
      setRegionClassification('규제지역', {
        uncertain: true,
        locationLabel: '경기도 내 세부 지역 미정',
      });
      return;
    }
    const mixed = GYEONGGI_MIXED_AREAS[value];
    if (mixed) {
      if (detailField) detailField.hidden = false;
      if (detailLabel) detailLabel.textContent = mixed.label;
      const detailParticle = mixed.label.endsWith('역') ? '을' : '를';
      setSelectOptions(detailSelect, `${mixed.label}${detailParticle} 선택해주세요`, [
        ['unknown', '아직 정확히 정하지 않았어요'],
        ...mixed.options,
      ]);
      return;
    }
    const region = GYEONGGI_FULL_REGULATED.has(value) ? '규제지역' : '수도권';
    setRegionClassification(region, { locationLabel: `경기도 ${value}` });
  }

  function handleRegionDetailChange(value) {
    regionSelection.detail = value;
    resetRegionClassification();
    if (!value) return;
    const baseLabel = `경기도 ${regionSelection.city}`;
    if (value === 'unknown') {
      setRegionClassification('규제지역', {
        uncertain: true,
        locationLabel: `${baseLabel} 세부 지역 미정`,
      });
      return;
    }
    const mixed = GYEONGGI_MIXED_AREAS[regionSelection.city];
    const detailName = mixed?.options.find(item => item[0] === value)?.[1] || '';
    setRegionClassification(value.startsWith('regulated') ? '규제지역' : '수도권', {
      locationLabel: `${baseLabel} ${detailName}`.trim(),
    });
  }

  function initializeRegionSelector() {
    setSelectOptions(document.getElementById('regionProvinceSelect'), '시·도를 선택해주세요', REGION_PROVINCES);
  }

  function restoreRegionSelectorUi(savedSelection) {
    if (!savedSelection?.province) return;
    const province = document.getElementById('regionProvinceSelect');
    if (province) province.value = savedSelection.province;
    handleRegionProvinceChange(savedSelection.province);
    if (savedSelection.city) {
      const city = document.getElementById('regionCitySelect');
      if (city) city.value = savedSelection.city;
      handleRegionCityChange(savedSelection.city);
    }
    if (savedSelection.detail) {
      const detail = document.getElementById('regionDetailSelect');
      let savedDetail = savedSelection.detail;
      if (savedDetail === 'regulated' && savedSelection.city === '용인시') savedDetail = 'unknown';
      if (savedDetail === 'regulated' && savedSelection.city === '화성시') savedDetail = 'regulated_dongtan';
      if (savedDetail === 'metro' && savedSelection.city === '용인시') savedDetail = 'metro_cheoin';
      if (savedDetail === 'metro' && savedSelection.city === '화성시') savedDetail = 'metro_elsewhere';
      if (detail) detail.value = savedDetail;
      handleRegionDetailChange(savedDetail);
    }
  }

  window.handleRegionProvinceChange = handleRegionProvinceChange;
  window.handleRegionCityChange = handleRegionCityChange;
  window.handleRegionDetailChange = handleRegionDetailChange;

  function persistLatestCalculation(calculatorType, inputPayload) {
    const bridge = window.KakaoAuthBridge;
    if (!bridge || typeof bridge.saveLatestCalculation !== 'function') return;
    bridge.saveLatestCalculation({
      calculatorType,
      inputPayload,
      schemaVersion: 1,
    });
  }

  function collectFundCalculation() {
    return {
      household: answers.household,
      house: answers.house,
      children: answers.children,
      region: answers.region,
      regionSelection: { ...regionSelection },
      incomeType: answers.incomeType || 'salary',
      businessPeriod: answers.businessPeriod,
      income: document.getElementById('income')?.value || '',
      applicantIncome: document.getElementById('applicantIncome')?.value || '',
      spouseIncome: document.getElementById('spouseIncome')?.value || '',
      price: document.getElementById('price')?.value || '',
      asset: document.getElementById('asset')?.value || '',
      otherLoanNone: Boolean(document.getElementById('otherLoanNone')?.checked),
      otherLoanPrincipal: document.getElementById('otherLoanPrincipal')?.value || '',
      otherLoanRate: document.getElementById('otherLoanRate')?.value || '',
      otherLoanYears: document.getElementById('otherLoanYears')?.value || '',
    };
  }

  function getStoredFundInputSnapshot() {
    if (latestFundInputSnapshot) return latestFundInputSnapshot;
    const raw = document.getElementById('resultContent')?.dataset.fundInputSnapshot;
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch (_) {
      return null;
    }
  }

  function collectBankCalculation() {
    return {
      firstBuyer: bankFirstBuyer,
      regionKey: bankRegionKey,
      price: document.getElementById('bankPrice')?.value || '',
      income: document.getElementById('bankIncome')?.value || '',
      loan: document.getElementById('bankLoan')?.value || '',
      years: document.getElementById('bankYears')?.value || '',
      mortgageTypes: [...bankFilter.mrtg],
      rateTypes: [...bankFilter.rate],
      repaymentTypes: [...bankFilter.rpay],
    };
  }

  function hideRecentCalculationToast() {
    document.getElementById('recentCalculationToast')?.classList.remove('show');
  }

  function formatRecentNumber(value, label, unit) {
    const number = Number(value);
    if (!Number.isFinite(number) || number <= 0) return '';
    return `${label} ${number.toLocaleString(undefined, { maximumFractionDigits: 1 })}${unit}`;
  }

  function getRecentCalculationSummary(calculation) {
    const input = calculation?.inputPayload || {};
    if (calculation?.calculatorType === 'fund') {
      const location = input.regionSelection?.locationLabel || input.region || '';
      return {
        title: `최근 기금대출 계산${input.house ? ` · ${input.house}` : ''}`,
        summary: [
          location,
          formatRecentNumber(input.price, '주택', '억'),
          formatRecentNumber(input.income, '소득', '만원'),
        ].filter(Boolean).join(' · '),
      };
    }
    return {
      title: `최근 시중대출 계산${input.firstBuyer === 'Y' ? ' · 생애최초' : ''}`,
      summary: [
        formatRecentNumber(input.price, '주택', '억'),
        formatRecentNumber(input.loan, '대출', '억'),
        formatRecentNumber(input.years, '기간', '년'),
      ].filter(Boolean).join(' · '),
    };
  }

  function showRecentCalculationToast(calculation) {
    // Keep recent-resume guidance scoped to the fund-loan flow.
    if (!calculation || calculation.calculatorType !== 'fund') return;
    pendingRecentCalculation = calculation;
    const toast = document.getElementById('recentCalculationToast');
    if (!toast) return;
    document.getElementById('entryToast')?.classList.remove('show', 'is-hiding');
    const copy = getRecentCalculationSummary(calculation);
    const title = document.getElementById('recentCalculationToastTitle');
    const summary = document.getElementById('recentCalculationToastSummary');
    if (title) title.textContent = copy.title;
    if (summary) summary.textContent = copy.summary;
    toast.classList.add('show');
  }

  document.addEventListener('pointerdown', event => {
    const toast = document.getElementById('recentCalculationToast');
    if (!toast?.classList.contains('show') || toast.contains(event.target)) return;
    hideRecentCalculationToast();
  }, true);

  function selectSavedOption(group, value) {
    if (!value) return;
    document.querySelectorAll(`[data-group="${group}"]`).forEach(card => {
      card.classList.toggle('selected', card.dataset.val === value);
    });
  }

  function restoreFundCalculation(input) {
    startCalculatorFlow();
    loanType = 'fund';
    selectSavedOption('loanType', 'fund');
    ['household', 'house', 'children', 'region'].forEach(key => {
      answers[key] = input[key] || null;
      if (key !== 'region') selectSavedOption(key, answers[key]);
    });
    if (input.regionSelection?.province) restoreRegionSelectorUi(input.regionSelection);
    answers.incomeType = input.incomeType === 'business' ? 'business' : 'salary';
    answers.businessPeriod = answers.incomeType === 'business' ? input.businessPeriod || null : null;
    selectSavedOption('incomeType', answers.incomeType);
    selectSavedOption('businessPeriod', answers.businessPeriod);
    updateIncomeTypeUi();

    ['income', 'price', 'asset', 'otherLoanPrincipal', 'otherLoanRate', 'otherLoanYears'].forEach(id => {
      const inputKey = id;
      const element = document.getElementById(id);
      if (element) element.value = input[inputKey] ?? '';
    });
    ['applicantIncome', 'spouseIncome'].forEach(id => {
      const element = document.getElementById(id);
      if (element) element.value = input[id] ?? '';
    });
    updateIncomeHouseholdUi();
    const none = document.getElementById('otherLoanNone');
    if (none) none.checked = Boolean(input.otherLoanNone);
    toggleOtherLoanNone();

    const values = validateFundInputsForResult();
    if (!values) return;
    renderResult(values.income, values.price, values.asset, values.otherLoanInterest);
    navigateTo(9, 'forward');
    resetResultScroll();
    document.getElementById('bottomNav').style.display = 'none';
    document.getElementById('progressWrap').style.display = 'none';
  }

  function setBankFilterFromSaved(input) {
    const saved = {
      mrtg: Array.isArray(input.mortgageTypes) ? input.mortgageTypes : ['A'],
      rate: Array.isArray(input.rateTypes) ? input.rateTypes : ['F', 'C'],
      rpay: Array.isArray(input.repaymentTypes) ? input.repaymentTypes : ['D', 'S'],
    };
    const allowed = { mrtg: ['A', 'E'], rate: ['F', 'C'], rpay: ['D', 'S'] };
    Object.keys(saved).forEach(key => {
      const valid = saved[key].filter(value => allowed[key].includes(value));
      bankFilter[key] = valid.length ? valid : [...allowed[key]];
    });
    [['mrtg', 'mrtg'], ['rate', 'rate'], ['rpay', 'rpay']].forEach(([key, prefix]) => {
      allowed[key].forEach(value => {
        document.getElementById(prefix + value)?.classList.toggle('active', bankFilter[key].includes(value));
      });
    });
  }

  function restoreBankCalculation(input) {
    startCalculatorFlow();
    loanType = 'bank';
    selectSavedOption('loanType', 'bank');
    showBankLoanScreen();
    bankFirstBuyer = input.firstBuyer === 'Y' ? 'Y' : 'N';
    document.getElementById('fbY')?.classList.toggle('active', bankFirstBuyer === 'Y');
    document.getElementById('fbN')?.classList.toggle('active', bankFirstBuyer !== 'Y');
    const regionSelect = document.getElementById('bankRegionSelect');
    if (regionSelect) regionSelect.value = input.regionKey || '';
    selectRegionDetail(input.regionKey || '');
    const valueMap = { bankPrice: 'price', bankIncome: 'income', bankLoan: 'loan', bankYears: 'years' };
    Object.entries(valueMap).forEach(([id, key]) => {
      const element = document.getElementById(id);
      if (element) element.value = input[key] ?? '';
    });
    setBankFilterFromSaved(input);
    updateBankCalc();
    checkBankSearchBtn();
    searchBankLoans();
  }

  function continueRecentCalculation() {
    const calculation = pendingRecentCalculation;
    pendingRecentCalculation = null;
    hideRecentCalculationToast();
    const input = calculation?.inputPayload;
    if (!input || typeof input !== 'object') return;
    if (calculation.calculatorType === 'fund') restoreFundCalculation(input);
    if (calculation.calculatorType === 'bank') restoreBankCalculation(input);
  }

  window.showRecentCalculationToast = showRecentCalculationToast;
  window.continueRecentCalculation = continueRecentCalculation;

  function haptic(ms) {
    if (navigator.vibrate) navigator.vibrate(ms || 8);
  }

  document.querySelectorAll('.option-card').forEach(card => {
    card.addEventListener('click', () => {
      haptic(8);
      const group = card.dataset.group;
      document.querySelectorAll(`[data-group="${group}"]`).forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      answers[group] = card.dataset.val;
      if (group === 'incomeType') {
        updateIncomeTypeUi();
        updateIncomeHouseholdUi();
      }
      if (group === 'household' || group === 'children') updateIncomeHouseholdUi();
      if (group === 'businessPeriod') updateBusinessPeriodNote();
      updateNextBtn();
    });
  });

  function businessPeriodCopy(period) {
    if (period === 'under1y') return '사업기간이 짧으면 신고소득 자료가 부족해 실제 심사에서 추가 확인이 필요할 수 있어요.';
    if (period === 'over1y') return '신고소득 자료를 기준으로 인정소득이 확인될 수 있어요.';
    if (period === 'over2y') return '최근 신고소득 기준으로 심사되며, 은행 기준에 따라 인정액이 달라질 수 있어요.';
    return '사업기간을 선택하면 실제 심사 시 주의할 점을 함께 안내해드려요.';
  }

  function updateBusinessPeriodNote() {
    const note = document.getElementById('businessPeriodNote');
    if (note) note.textContent = businessPeriodCopy(answers.businessPeriod);
  }

  function updateIncomeTypeUi() {
    const isBusiness = answers.incomeType === 'business';
    const title = document.getElementById('incomeFieldTitle');
    const help = document.getElementById('incomeFieldHelp');
    const businessFields = document.getElementById('businessIncomeFields');
    if (title) title.textContent = usesCoupleIncome()
      ? '부부 각각의 세전 연소득'
      : (isBusiness ? '사업소득 포함 합산소득' : '직장인 세전 연봉 합산');
    if (help) help.innerHTML = isBusiness
      ? '부부 중 한 명이라도 사업자·프리랜서 소득이 있으면 선택해주세요.<br>직장인 세전 연봉과 사업자 소득금액을 합산해 입력하면 돼요.'
      : '부부 모두 직장인이면 세전 연봉을 합산해 입력해주세요.<br>원천징수영수증이나 급여명세로 확인되는 금액 기준이에요.';
    if (businessFields) businessFields.hidden = !isBusiness;
    updateBusinessPeriodNote();
  }

  // 신혼부부(2026.10 개별소득 기준)와 신생아 특례(외벌이 1.3억 / 맞벌이 2억)는 부부 소득을 각각 받는다.
  function usesCoupleIncome() {
    return answers.household === '신혼' || answers.children === '신생아';
  }

  function readOptionalNumberInput(id) {
    const raw = document.getElementById(id)?.value;
    if (raw === undefined || raw === null || String(raw).trim() === '') return NaN;
    return Number(raw);
  }

  function getCoupleIncomeValues() {
    const applicantIncome = readOptionalNumberInput('applicantIncome');
    const spouseIncome = readOptionalNumberInput('spouseIncome');
    return {
      applicantIncome: Number.isFinite(applicantIncome) ? applicantIncome : null,
      spouseIncome: Number.isFinite(spouseIncome) ? spouseIncome : null,
    };
  }

  function syncCoupleIncomeTotal() {
    if (!usesCoupleIncome()) return;
    const values = getCoupleIncomeValues();
    const hasBoth = values.applicantIncome !== null && values.spouseIncome !== null;
    const total = hasBoth ? values.applicantIncome + values.spouseIncome : 0;
    const income = document.getElementById('income');
    const totalLabel = document.getElementById('coupleIncomeTotal');
    if (income) income.value = hasBoth ? String(total) : '';
    if (totalLabel) totalLabel.textContent = `${total.toLocaleString()}만원`;
    updateNextBtn();
  }

  function updateIncomeHouseholdUi() {
    const isNewlywed = usesCoupleIncome();
    const policyNote = document.getElementById('coupleIncomePolicyNote');
    if (policyNote) policyNote.textContent = answers.household === '신혼'
      ? '2026년 10월부터 신혼부부는 기존 합산소득 기준과 부부 중 1인의 연소득 기준을 함께 비교해요. 더 정확한 판정을 위해 각각 입력해주세요.'
      : '신생아 특례는 외벌이 1.3억, 맞벌이 2억까지 소득 기준이 달라요. 배우자 소득이 없으면 0을 입력해주세요.';
    const singleField = document.getElementById('incomeSingleField');
    const coupleFields = document.getElementById('coupleIncomeFields');
    const title = document.getElementById('incomeFieldTitle');
    const help = document.getElementById('incomeFieldHelp');
    if (singleField) singleField.hidden = isNewlywed;
    if (coupleFields) coupleFields.hidden = !isNewlywed;
    if (title && isNewlywed) title.textContent = '부부 각각의 세전 연소득';
    if (help && isNewlywed) help.innerHTML = answers.incomeType === 'business'
      ? '각자 직장인 세전 연봉과 사업소득금액을 합산해 입력해주세요.<br>실제 인정소득은 금융기관의 증빙 심사에 따라 달라질 수 있어요.'
      : '각자의 원천징수영수증이나 급여명세에서 확인되는 세전 연봉을 입력해주세요.';
    if (isNewlywed) syncCoupleIncomeTotal();
    else updateIncomeTypeUi();
  }

  window.updateIncomeTypeUi = updateIncomeTypeUi;
  window.updateBusinessPeriodNote = updateBusinessPeriodNote;
  window.updateIncomeHouseholdUi = updateIncomeHouseholdUi;
  updateIncomeTypeUi();
  initializeRegionSelector();

  ['income','applicantIncome','spouseIncome','price','asset','otherLoanPrincipal','otherLoanRate','otherLoanYears'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', id === 'applicantIncome' || id === 'spouseIncome' ? syncCoupleIncomeTotal : updateNextBtn);
  });

  function canProceed() {
    if (current === 0) return !!loanType;
    if (current === 1) return !!answers.household;
    if (current === 2) return !!answers.house;
    if (current === 3) return !!answers.children;
    if (current === 4) return !!answers.region;
    if (current === 5) {
      const incomeReady = usesCoupleIncome()
        ? document.getElementById('applicantIncome')?.value !== '' && document.getElementById('spouseIncome')?.value !== ''
        : document.getElementById('income').value !== '';
      return incomeReady && (answers.incomeType !== 'business' || !!answers.businessPeriod);
    }
    if (current === 6) return document.getElementById('price').value !== '';
    if (current === 7) return document.getElementById('asset').value !== '';
    if (current === 8) {
      const noneChecked = document.getElementById('otherLoanNone')?.checked;
      const principal   = document.getElementById('otherLoanPrincipal')?.value;
      const rate        = document.getElementById('otherLoanRate')?.value;
      const years       = document.getElementById('otherLoanYears')?.value;
      return noneChecked || (principal !== '' && rate !== '' && years !== '');
    }
    return true;
  }

  function updateNextBtn() {
    const btnNext = document.getElementById('btnNext');
    const btnEditDone = document.getElementById('btnEditDone');
    const canGo = canProceed();
    if (btnNext) {
      btnNext.disabled = !canGo;
      btnNext.textContent = isFundEditMode ? '다음' : '다음';
    }
    if (btnEditDone) btnEditDone.disabled = !canGo;
    syncFundEditNav();
  }

  function syncFundEditNav() {
    const bottomNav = document.getElementById('bottomNav');
    const btnEditDone = document.getElementById('btnEditDone');
    if (bottomNav) bottomNav.classList.toggle('is-edit-mode', !!isFundEditMode);
    if (btnEditDone) btnEditDone.hidden = !isFundEditMode;
  }

  function setProgress(step) {
    const step2 = step > 0 ? step - 1 : 0;  // intro 제외
    const pct = step2 >= TOTAL ? 100 : Math.round((step2 / TOTAL) * 100);
    document.getElementById('progressFill').style.width = pct + '%';
    document.getElementById('progressLabel').textContent = step2 < TOTAL && step > 0 ? `${step2 + 1} / ${TOTAL}` : (step >= TOTAL + 1 ? '완료' : '');
  }

  function resetResultScroll() {
    const resultSlide = document.querySelector('.result-slide');
    if (!resultSlide) return;
    resultSlide.scrollTop = 0;
    requestAnimationFrame(() => { resultSlide.scrollTop = 0; });
    window.setTimeout(() => { resultSlide.scrollTop = 0; }, 280);
  }

  // DTI 기타부채 추정금리: 실제 금리가 아니라 "한국은행 예금은행 가계대출 가중평균금리(잔액 기준) + 1%p"
  // (주택금융공사 보금자리론 업무처리기준 제5장). 2026년 9월 잔액 기준 4.58% + 1%p
  const DTI_OTHER_DEBT_BASE_RATE = 4.58;
  const DTI_OTHER_DEBT_RATE = DTI_OTHER_DEBT_BASE_RATE + 1;

  // 기타대출 연간 이자 추정(만원) = 잔액 × 추정금리
  function calculateCurrentOtherLoanInterest() {
    const noneChecked = document.getElementById('otherLoanNone')?.checked;
    if (noneChecked) return 0;
    const principal = parseFloat(document.getElementById('otherLoanPrincipal')?.value) || 0;
    if (!(principal > 0)) return 0;
    return Math.round(principal * 10000 * (DTI_OTHER_DEBT_RATE / 100));
  }

  function readFundInputValues() {
    const coupleIncome = usesCoupleIncome() ? getCoupleIncomeValues() : { applicantIncome: null, spouseIncome: null };
    return {
      income: parseFloat(document.getElementById('income')?.value),
      applicantIncome: coupleIncome.applicantIncome,
      spouseIncome: coupleIncome.spouseIncome,
      price: parseFloat(document.getElementById('price')?.value),
      asset: parseFloat(document.getElementById('asset')?.value),
      otherLoanInterest: calculateCurrentOtherLoanInterest(),
    };
  }

  function validateFundInputsForResult() {
    const { income, applicantIncome, spouseIncome, price, asset } = readFundInputValues();
    if (usesCoupleIncome() && (applicantIncome === null || applicantIncome < 0 || spouseIncome === null || spouseIncome < 0)) {
      document.getElementById('incomeErr').textContent = '본인과 배우자의 연소득을 각각 입력해주세요';
      return null;
    }
    if (isNaN(income) || income < 0) { document.getElementById('incomeErr').textContent = '올바른 소득을 입력해주세요'; return null; }
    if (isNaN(price)  || price  < 0) { document.getElementById('priceErr').textContent  = '올바른 금액을 입력해주세요'; return null; }
    if (isNaN(asset)  || asset  < 0) { document.getElementById('assetErr').textContent  = '올바른 금액을 입력해주세요'; return null; }
    return readFundInputValues();
  }

  function showFundEditFeedback() {
    const toast = document.getElementById('prefToast');
    if (!toast) return;
    const original = toast.innerHTML;
    toast.innerHTML = '<span class="pref-toast-icon" data-icon="check" data-icon-size="16"></span>조건을 다시 계산했어요';
    if (typeof window.renderIcons === 'function') window.renderIcons(toast);
    showPrefToast();
    window.setTimeout(function() {
      toast.innerHTML = original;
      if (typeof window.renderIcons === 'function') window.renderIcons(toast);
    }, 3600);
  }

  function completeFundEdit() {
    if (!canProceed()) {
      updateNextBtn();
      return;
    }
    const values = validateFundInputsForResult();
    if (!values) return;
    isFundEditMode = false;
    pendingFundEditFeedback = true;
    syncFundEditNav();
    renderResult(values.income, values.price, values.asset, values.otherLoanInterest);
    navigateTo(9, 'forward');
    resetResultScroll();
    const bottomNav = document.getElementById('bottomNav');
    const progressWrap = document.getElementById('progressWrap');
    if (bottomNav) bottomNav.style.display = 'none';
    if (progressWrap) progressWrap.style.display = 'none';
  }

  function goNext() {
    // intro 슬라이드: 선택에 따라 분기
    if (current === 0) {
      if (loanType === 'bank') {
        showBankLoanScreen();
        return;
      }
      // 기금대출: 다음 슬라이드(slide 1)로
      navigateTo(1, 'forward');
      return;
    }
    if (current === 8) {
      const values = validateFundInputsForResult();
      if (!values) return;
      renderResult(values.income, values.price, values.asset, values.otherLoanInterest);
      navigateTo(9, 'forward');
      resetResultScroll();
      document.getElementById('bottomNav').style.display = 'none';
      document.getElementById('progressWrap').style.display = 'none';
      if (PaywallController.isGuestMode) setTimeout(showPayPopup, 400);
      return;
    }
    navigateTo(current + 1, 'forward');
  }

  function toggleOtherLoanNone(options = {}) {
    const checked = document.getElementById('otherLoanNone')?.checked;
    const wrap    = document.getElementById('otherLoanInputWrap');
    const label   = document.getElementById('otherLoanNoneLabel');
    if (wrap) {
      wrap.style.opacity = checked ? '0.4' : '1';
      wrap.classList.toggle('is-disabled', checked);
    }
    if (label) label.classList.toggle('is-checked', !!checked);
    if (checked && options.clearValues !== false) {
      document.getElementById('otherLoanPrincipal').value = '';
      document.getElementById('otherLoanRate').value = '';
      document.getElementById('otherLoanYears').value = '';
    }
    updateNextBtn();
  }

  function goBack() {
    if (current === 0) return;
    if (isFundEditMode) {
      completeFundEdit();
      return;
    }
    navigateTo(current - 1, 'back');
  }

  function resetCalculatorToIntro() {
    isFundEditMode = false;
    pendingFundEditFeedback = false;
    const allSlides = document.querySelectorAll('.slide');
    allSlides.forEach(slide => {
      slide.classList.remove('active', 'exit-left', 'exit-right');
      Array.from(slide.children).forEach(c => c.classList.remove('slide-child-enter'));
    });

    current = 0;
    if (allSlides[0]) allSlides[0].classList.add('active');
    setProgress(0);
    document.getElementById('bottomNav').style.display = 'flex';
    document.getElementById('progressWrap').style.display = 'block';
    document.getElementById('btnBack').disabled = true;
    syncFundEditNav();
    updateNextBtn();
  }

  function startCalculatorFlow() {
    restartApp({ showDashboardAfterReset: false });
    resetCalculatorToIntro();
    showCalculator();
  }

  function startCalculatorFromApartment(options = {}) {
    const selectedLoanType = options.loanType === 'bank' ? 'bank' : 'fund';
    const price = Number(options.price);

    restartApp({ showDashboardAfterReset: false });
    resetCalculatorToIntro();

    const priceInput = document.getElementById('price');
    if (priceInput && Number.isFinite(price) && price > 0) {
      priceInput.value = String(price);
    }

    showCalculator();
    selectLoanType(selectedLoanType);

    if (selectedLoanType === 'bank') {
      showBankLoanScreen();
      if (options.regionKey) {
        const regionSelect = document.getElementById('bankRegionSelect');
        if (regionSelect && [...regionSelect.options].some(option => option.value === options.regionKey)) {
          regionSelect.value = options.regionKey;
          selectRegionDetail(options.regionKey);
        }
      }
      const bankPriceInput = document.getElementById('bankPrice');
      if (bankPriceInput && Number.isFinite(price) && price > 0) {
        bankPriceInput.value = String(price);
        updateBankCalc();
        checkBankSearchBtn();
      }
      return;
    }

    window.setTimeout(() => {
      if (current === 0) navigateTo(1, 'forward');
    }, 80);
  }

  function navigateTo(next, direction = 'forward') {
    const allSlides = document.querySelectorAll('.slide');
    const exitClass = direction === 'forward' ? 'exit-left' : 'exit-right';

    allSlides[current].classList.remove('active');
    Array.from(allSlides[current].children).forEach(c => c.classList.remove('slide-child-enter'));
    allSlides[current].classList.add(exitClass);

    const prev = current;
    current = next;
    setProgress(current);
    if (current !== 9) unmountResultFloatingSummary();
    document.getElementById('btnBack').disabled = current === 0;
    updateNextBtn();

    setTimeout(() => {
      allSlides[prev].classList.remove(exitClass);
      Array.from(allSlides[current].children).forEach((child, i) => {
        child.classList.remove('slide-child-enter');
        void child.offsetWidth;
        child.style.setProperty('--enter-delay', `${i * 70}ms`);
        child.classList.add('slide-child-enter');
      });
      allSlides[current].style.transition = 'none';
      allSlides[current].classList.add('active');
      void allSlides[current].offsetWidth;
      allSlides[current].style.transition = '';
      const shouldAutoFocusInput = current !== 9;
      const inp = shouldAutoFocusInput
        ? allSlides[current].querySelector('input:not([type="hidden"]):not([disabled])')
        : null;
      if (inp) {
        setTimeout(() => {
          try {
            inp.focus({ preventScroll: true });
          } catch (_) {
            inp.focus();
          }
        }, 350);
      }
    }, 240);
  }


  // ── 대출 유형 선택 ──
  function selectLoanType(type) {
    loanType = type;
    document.querySelectorAll('[data-group="loanType"]').forEach(c => c.classList.remove('selected'));
    document.querySelector(`[data-val="${type}"]`).classList.add('selected');
    updateNextBtn();
  }

  // ── 시중대출 화면 표시 ──
  function showBankLoanScreen() {
    const allSlides = document.querySelectorAll('.slide');
    allSlides[current].classList.remove('active');
    Array.from(allSlides[current].children).forEach(c => c.classList.remove('slide-child-enter'));
    allSlides[current].classList.add('exit-left');
    const prev = current;
    setTimeout(() => allSlides[prev].classList.remove('exit-left'), 380);

    document.getElementById('bottomNav').style.display = 'none';
    document.getElementById('progressWrap').style.display = 'none';

    const resultSlide = document.querySelector('[data-slide="8"]');
    resultSlide.classList.add('active');
    resultSlide.innerHTML = buildBankLoanFormHtml();
    resetResultScroll();
    current = allSlides.length - 1;
    setTimeout(showBankNotice, 400); // 슬라이드 전환 후 팝업
  }

  // ── 시중대출 입력 폼 HTML ──
  function buildBankLoanFormHtml() {
    return `
      <div style="display:flex;flex-direction:column;gap:0">
      <div class="result-header-area">
        <div class="result-badge-wrap">
          <div class="result-icon blue">${icon('landmark', 28)}</div>
          <div>
            <div class="result-option-label blue">시중 주택담보대출</div>
            <div class="result-title">조건을 입력해주세요</div>
          </div>
        </div>
        <div style="margin-top:10px;display:inline-flex;align-items:center;gap:6px;padding:5px 12px;border-radius:20px;background:rgba(48,209,88,0.1);border:1px solid rgba(48,209,88,0.25)">
          <span style="width:7px;height:7px;border-radius:50%;background:var(--green);display:inline-block;animation:pulse-dot 1.8s ease-in-out infinite"></span>
          <span style="font-size:11px;font-weight:600;color:var(--green);letter-spacing:-0.1px">실시간 대출 규제 반영 중</span>
        </div>
      </div>

      <div class="result-group" style="display:flex;flex-direction:column;gap:10px;margin-top:8px;padding:14px 14px">

        <div class="bank-form-row" style="align-items:center">
          <label class="bank-form-label">생애최초</label>
          <div style="display:flex;gap:8px;">
            <button class="bank-tag-btn" id="fbY" onclick="selectFirstBuyer('Y',this)">예</button>
            <button class="bank-tag-btn active" id="fbN" onclick="selectFirstBuyer('N',this)">아니오</button>
          </div>
        </div>

        <div class="bank-form-row">
          <label class="bank-form-label">지역</label>
          <select class="bank-region-select" id="bankRegionSelect" onchange="selectRegionDetail(this.value)">
            <option value="">지역을 선택해주세요</option>
            <optgroup label="🔴 규제지역 (LTV 40%)">
              <option value="reg_seoul">서울특별시 (전역)</option>
              <option value="reg_gwacheon">경기 과천시</option>
              <option value="reg_gwangmyeong">경기 광명시</option>
              <option value="reg_seongnam">경기 성남시 (분당·수정·중원구)</option>
              <option value="reg_suwon">경기 수원시 (영통·장안·팔달구)</option>
              <option value="reg_anyang">경기 안양시 (동안구)</option>
              <option value="reg_yongin">경기 용인시 (수지구)</option>
              <option value="reg_yongin_giheung">경기 용인시 (기흥구)</option>
              <option value="reg_hwaseong_dongtan">경기 화성시 (동탄구)</option>
              <option value="reg_guri">경기 구리시</option>
              <option value="reg_uiwang">경기 의왕시</option>
              <option value="reg_hanam">경기 하남시</option>
            </optgroup>
            <optgroup label="수도권 (LTV 70%)">
              <option value="incheon_gangwha">인천 강화군·옹진군</option>
              <option value="incheon_special">인천 서구 일부·경제특구</option>
              <option value="incheon_etc">인천 그 외</option>
              <option value="metro_anyang_manan">경기 안양시 (만안구 · 비규제)</option>
              <option value="metro_city">경기 의정부·고양·수원 일부·부천·광명 일부·과천 일부·의왕 일부·군포·용인·화성 일부·세종·김포</option>
              <option value="siheung_banwol">시흥 반월특수지역</option>
              <option value="siheung_etc">시흥 그 외</option>
              <option value="namyangju_core">남양주 호평·별내·금곡·일패·이패·삼패·가운·수석·지금·도농</option>
              <option value="namyangju_etc">남양주 그 외</option>
              <option value="gyeonggi_city">경기 안산시·광주시·파주시·이천시·평택시</option>
            </optgroup>
            <optgroup label="광역시 (LTV 70%)">
              <option value="metro_gun">광주·대구·대전·부산·울산 군지역</option>
              <option value="metro_etc">광주·대구·대전·부산·울산 그 외</option>
            </optgroup>
            <optgroup label="그 외 (LTV 70%)">
              <option value="other">그 밖의 지역</option>
            </optgroup>
          </select>
        </div>
        <div id="bankRegionHint" class="bank-field-hint">규제지역인지에 따라 LTV가 달라져요</div>

        <div class="bank-form-row">
          <label class="bank-form-label">주택가격</label>
          <div class="bank-input-wrap">
            <input class="bank-input" id="bankPrice" type="number" min="0" step="1" inputmode="numeric" placeholder="예: 50000" data-amount="eok" oninput="updateBankCalc()">
            <span class="bank-unit">만원</span>
          </div>
        </div>

        <div class="bank-form-row">
          <label class="bank-form-label">대출금액</label>
          <div class="bank-input-wrap">
            <input class="bank-input" id="bankLoan" type="number" min="0" step="1" inputmode="numeric" placeholder="예: 30000" data-amount="eok" oninput="updateBankCalc()">
            <span class="bank-ltv-badge" id="bankLtvBadge"></span>
            <span class="bank-unit">만원</span>
          </div>
        </div>
        <div id="bankLoanMsg" class="bank-field-hint">주택가격을 넣으면 최대 한도를 알려드려요</div>

        <div class="bank-form-row">
          <label class="bank-form-label">연소득</label>
          <div class="bank-input-wrap">
            <input class="bank-input" id="bankIncome" type="number" min="0" step="100" inputmode="numeric" placeholder="예: 5000" data-amount="manwon" oninput="updateBankCalc()">
            <span class="bank-unit">만원</span>
          </div>
        </div>
        <div id="bankIncomeMsg" class="bank-field-hint">세전 기준이에요. DSR 한도를 계산할 때 써요</div>

        <div class="bank-form-row" style="align-items:center">
          <label class="bank-form-label">대출기간</label>
          <div class="bank-year-chips" id="bankYearChips">
            ${[10, 20, 30, 40].map(y => `<button type="button" class="bank-tag-btn${y === 30 ? ' active' : ''}" data-bank-years="${y}" onclick="selectBankYears(${y})">${y}년</button>`).join('')}
          </div>
          <input type="hidden" id="bankYears" value="30">
        </div>
        <div id="bankYearsMsg" class="bank-field-hint"></div>

        <div class="bank-form-row" style="align-items:center">
          <label class="bank-form-label">주택종류</label>
          <div style="display:flex;gap:8px;">
            <button class="bank-tag-btn active" id="mrtgA" onclick="toggleMrtg('A',this)">아파트</button>
            <button class="bank-tag-btn" id="mrtgE" onclick="toggleMrtg('E',this)">아파트외</button>
          </div>
        </div>

        <div class="bank-form-row" style="align-items:center">
          <label class="bank-form-label">금리방식</label>
          <div style="display:flex;gap:8px;">
            <button class="bank-tag-btn active" id="rateF" onclick="toggleRate('F',this)">고정</button>
            <button class="bank-tag-btn active" id="rateC" onclick="toggleRate('C',this)">변동</button>
          </div>
        </div>

        <div class="bank-form-row" style="align-items:center">
          <label class="bank-form-label">상환방식</label>
          <div style="display:flex;gap:8px;">
            <button class="bank-tag-btn active" id="rpayD" onclick="toggleRpay('D',this)">분할상환</button>
            <button class="bank-tag-btn active" id="rpayS" onclick="toggleRpay('S',this)">만기일시</button>
          </div>
        </div>

      </div>

      <div id="bankLimitSummary" class="bank-limit-summary"></div>

      <button class="btn-next" style="margin-top:12px;width:100%;height:52px;min-height:52px;display:flex;align-items:center;justify-content:center;flex-shrink:0;border-radius:14px;font-size:16px;font-weight:600;padding:0" id="bankSearchBtn" onclick="searchBankLoans()" disabled>
        지역을 선택해 주세요
      </button>

      <div id="bankResultArea" style="margin-top:16px"></div>

      <div class="result-spacer"></div>
      <button class="btn-restart" onclick="confirmRestart()">${icon('rotateCcw', 16)} 처음부터 다시하기</button>
      </div>
    `;
  }

  // ── 방공제 테이블 (단위: 만원) ──
  const BANG_TABLE = {
    // 규제지역 (서울 전역 + 경기 주요 지정 지역)
    reg_seoul:       5500,
    reg_gwacheon:    4800,
    reg_gwangmyeong: 4800,
    reg_seongnam:    4800,
    reg_suwon:       4800,
    reg_anyang:      4800,
    reg_yongin:      4800,
    reg_yongin_giheung: 4800,
    reg_hwaseong_dongtan: 4800,
    reg_guri:        4800,
    reg_uiwang:      4800,
    reg_hanam:       4800,
    // 수도권 일반
    incheon_gangwha: 2500,
    incheon_special: 2800,
    incheon_etc:     4800,
    metro_anyang_manan: 4800,
    metro_city:      4800,
    siheung_banwol:  2500,
    siheung_etc:     4800,
    namyangju_core:  4800,
    namyangju_etc:   2500,
    gyeonggi_city:   2800,
    metro_gun:       2500,
    metro_etc:       2800,
    other:           2500,
  };

  // 규제지역 — LTV 40% 적용
  const REG_ZONES = new Set([
    'reg_seoul','reg_gwacheon','reg_gwangmyeong','reg_seongnam',
    'reg_suwon','reg_anyang','reg_yongin','reg_yongin_giheung',
    'reg_hwaseong_dongtan','reg_guri','reg_uiwang','reg_hanam'
  ]);

  // 수도권 여부 (대출기간 30년 제한용)
  const METRO_REGIONS = new Set([
    'reg_seoul','reg_gwacheon','reg_gwangmyeong','reg_seongnam',
    'reg_suwon','reg_anyang','reg_yongin','reg_yongin_giheung',
    'reg_hwaseong_dongtan','reg_guri','reg_uiwang','reg_hanam',
    'incheon_gangwha','incheon_special','incheon_etc',
    'metro_anyang_manan','metro_city','siheung_banwol','siheung_etc',
    'namyangju_core','namyangju_etc','gyeonggi_city'
  ]);

  let bankRegionKey  = ''; // 선택된 지역 key
  let bankRegion     = 'M'; // 'M'=수도권, 'N'=비수도권 (기존 LTV 로직용)
  let bankFirstBuyer = 'N';

  function getBangAmount() {
    return BANG_TABLE[bankRegionKey] || 0; // 만원
  }

  function selectRegionDetail(val) {
    bankRegionKey = val;
    bankRegion    = METRO_REGIONS.has(val) ? 'M' : 'N';

    // 지역 아래 한 줄: LTV · 방공제 (상자를 새로 띄우지 않아 폼이 밀리지 않는다)
    const hint = document.getElementById('bankRegionHint');
    if (hint) {
      if (!val) {
        hint.textContent = '규제지역인지에 따라 LTV가 달라져요';
      } else {
        const bang = getBangAmount();
        const zone = REG_ZONES.has(val) ? '규제지역' : bankRegion === 'M' ? '수도권' : '비수도권';
        hint.innerHTML = `${zone} · LTV ${getBankLtvLimit()}%${bang > 0 ? ` · 방공제 <strong>${bang.toLocaleString()}만원</strong> 차감` : ''}`;
      }
    }

    // 수도권·규제지역 주담대 만기 최대 30년 (6·27 대책)
    const maxYears = bankRegion === 'M' || REG_ZONES.has(val) ? 30 : 50;
    document.querySelectorAll('[data-bank-years]').forEach(button => {
      button.disabled = Number(button.dataset.bankYears) > maxYears;
    });
    const yearsEl = document.getElementById('bankYears');
    if (yearsEl && Number(yearsEl.value) > maxYears) yearsEl.value = String(maxYears);
    const yearsMsg = document.getElementById('bankYearsMsg');
    if (yearsMsg) yearsMsg.textContent = maxYears === 30 ? '수도권·규제지역은 최대 30년까지예요' : '';

    updateBankCalc();
  }

  function selectBankYears(years) {
    const yearsEl = document.getElementById('bankYears');
    if (yearsEl) yearsEl.value = String(years);
    updateBankCalc();
  }

  function syncBankYearChips() {
    const current = Number(document.getElementById('bankYears')?.value) || 30;
    document.querySelectorAll('[data-bank-years]').forEach(button => {
      button.classList.toggle('active', Number(button.dataset.bankYears) === current);
    });
  }

  // 한도를 넘었을 때 '최대로 맞추기'
  function fitBankLoanToLimit(maxEok) {
    const loanEl = document.getElementById('bankLoan');
    if (!loanEl) return;
    loanEl.value = (Math.floor(Number(maxEok) * 100) / 100).toString();
    loanEl.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function checkBankSearchBtn() {
    const price    = parseFloat(document.getElementById('bankPrice')?.value);
    const loan     = parseFloat(document.getElementById('bankLoan')?.value);
    const years    = parseFloat(document.getElementById('bankYears')?.value);
    const searchBtn = document.getElementById('bankSearchBtn');
    if (!searchBtn) return;
    const missing = !bankRegionKey ? '지역을 선택해 주세요'
      : !(price > 0) ? '주택가격을 입력해 주세요'
      : !(loan > 0) ? '대출금액을 입력해 주세요'
      : !(years > 0) ? '대출기간을 선택해 주세요' : '';
    searchBtn.disabled    = Boolean(missing);
    searchBtn.style.opacity = missing ? '' : '1';
    searchBtn.textContent = missing || '내 조건으로 비교하기';
  }

  // ── 최초 1회 주의사항 팝업 ──
  function showBankNotice() {
    if (localStorage.getItem('bankNoticeSeen')) return;
    const overlay = document.createElement('div');
    overlay.className = 'bank-notice-overlay';
    overlay.id = 'bankNoticeOverlay';
    overlay.innerHTML = `
      <div class="bank-notice-sheet" id="bankNoticeSheet">
        <div class="bank-notice-title">⚠️ 시중 주담대 이용 전 확인사항</div>
        <div class="bank-notice-sub">실제 대출 신청 전 반드시 읽어주세요</div>
        <div class="bank-notice-item">
          <div class="bank-notice-icon">📊</div>
          <div class="bank-notice-text"><strong>전월 취급 평균금리 기준</strong>으로 표시됩니다. 실제 적용 금리는 신용도·소득·담보 심사 후 결정되며 다를 수 있습니다.</div>
        </div>
        <div class="bank-notice-item">
          <div class="bank-notice-icon">🔒</div>
          <div class="bank-notice-text"><strong>방공제(최우선변제 소액보증금)</strong>가 대출금에서 자동 차감 적용됩니다. 지역 선택 시 해당 금액이 반영돼요.</div>
        </div>
        <div class="bank-notice-item">
          <div class="bank-notice-icon">🏙️</div>
          <div class="bank-notice-text"><strong>규제지역(서울 전역·경기 주요 지정 지역)</strong>은 LTV 40%가 적용됩니다. 2026년 7월 1일부터 화성 동탄구·용인 기흥구·구리시도 포함돼요.</div>
        </div>
        <div class="bank-notice-item">
          <div class="bank-notice-icon">🗺️</div>
          <div class="bank-notice-text"><strong>토지거래허가구역</strong>은 대출 규제와 별도예요. 화성 동탄구·용인 기흥구·구리시는 2026년 7월 5일부터 2027년 12월 31일까지 적용됩니다.</div>
        </div>
        <div class="bank-notice-item">
          <div class="bank-notice-icon">${icon('landmark', 18)}</div>
          <div class="bank-notice-text">표시된 상품은 금융감독원 <strong>금융상품 한눈에</strong> 데이터 기준이며, 일부 상품은 누락될 수 있습니다.</div>
        </div>
        <div class="bank-notice-item">
          <div class="bank-notice-icon">📋</div>
          <div class="bank-notice-text"><strong>DSR 시뮬레이션</strong>은 무대출 상황 기준 참고용이며, 기존 대출이 있다면 실제 한도는 더 낮을 수 있습니다.</div>
        </div>
        <button class="btn-notice-confirm" onclick="closeBankNotice()">확인했어요</button>
      </div>
    `;
    document.querySelector('.app').appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add('open'));
  }

  function closeBankNotice() {
    localStorage.setItem('bankNoticeSeen', '1');
    const overlay = document.getElementById('bankNoticeOverlay');
    if (!overlay) return;
    overlay.classList.remove('open');
    setTimeout(() => overlay.remove(), 320);
  }

  // ── DSR 스트레스 가산금리 ──
  // 2025.10.16~ 수도권·규제지역 주담대 3.0%, 지방(비규제) 1.5%의 50% 반영(0.75%).
  // 고정형(혼합형·주기형)은 금리유형별로 일부만 반영 — 혼합형 약 80%·주기형 약 40%의 평균(60%)으로 추정.
  // 근거: 금융위 10·15 가계부채 대책, 은행연합회 2026년 하반기 운영기준
  // ⚠️ 지방 2단계(0.75%) 유예는 2026.12.31까지. 2027년 운영기준 발표되면 DSR_STRESS_RATE_LOCAL 재확인.
  const DSR_STRESS_RATE_METRO = 3.0;
  const DSR_STRESS_RATE_LOCAL = 0.75;
  const DSR_STRESS_FIXED_RATIO = 0.6;
  // DSR 시뮬레이션용 참고 금리 — 5대 은행 혼합형(5년 고정) 2026년 9월 연 4.89~7.29% 중
  // 우대금리를 일부 받은 일반 차주 수준(rent-vs-buy.js RVB_BANK_RATE와 같은 값). 시장 금리가 바뀌면 함께 갱신.
  const BANK_DSR_REFERENCE_RATE = 5.6;
  function getDsrStressRate() {
    const base = bankRegion === 'M' ? DSR_STRESS_RATE_METRO : DSR_STRESS_RATE_LOCAL;
    const onlyFixed = bankFilter.rate.includes('F') && !bankFilter.rate.includes('C');
    if (onlyFixed) return Math.round(base * DSR_STRESS_FIXED_RATIO * 100) / 100;
    return base;
  }

  // DSR 40% 기준 최대 월납입 → 최대 대출 가능 원금 역산
  // avgRate: 전월평균금리 (%) / years: 대출기간 / stressRate: 스트레스 가산금리
  function calcDsrMaxLoan(incomeMan, avgRate, years) {
    const maxMonthlyPayment = (incomeMan * 10000 * 0.4) / 12; // 연소득 × 40% ÷ 12
    const stressRate = getDsrStressRate();
    const effectiveRate = avgRate + stressRate; // 스트레스 금리 합산
    const r = effectiveRate / 12 / 100;
    const n = years * 12;
    if (r <= 0 || n <= 0) return Infinity;
    // 원리금균등 역산: P = PMT × (1-(1+r)^-n) / r
    const maxPrincipal = maxMonthlyPayment * (1 - Math.pow(1 + r, -n)) / r;
    return maxPrincipal / 100000000; // 억원 단위
  }

  // LTV 한도 계산 (규제지역·생애최초·지역 기반)
  function getBankLtvLimit() {
    if (REG_ZONES.has(bankRegionKey)) {
      // 규제지역: 생애최초 70%, 일반 40%
      return bankFirstBuyer === 'Y' ? 70 : 40;
    }
    if (bankFirstBuyer === 'Y') {
      return bankRegion === 'M' ? 70 : 80; // 비규제: 수도권 70%, 비수도권 80%
    }
    return 70;
  }

  // 고가주택 대출 한도 (규제지역 수도권 기준, 억원)
  // 고가주택 대출 한도 (규제지역 + 수도권 전체 적용, 억원)
  function getBankPriceLimit(price) {
    if (bankRegion !== 'M') return Infinity; // 지방은 한도 없음
    if (price <= 15) return 6;
    if (price <= 25) return 4;
    return 2;
  }

  function selectFirstBuyer(val, btn) {
    bankFirstBuyer = val;
    document.querySelectorAll('#fbY,#fbN').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    updateBankCalc();
  }

  // ── 시중대출 필터 + 전역 상태 ──
  const bankFilter   = { mrtg: ['A'], rate: ['F','C'], rpay: ['D','S'] };
  const BANK_OPERATIONAL_LIMITS = [
    {
      bankName: 'KB국민은행',
      aliases: ['국민은행', '케이비국민은행'],
      maxLoanEok: 3,
      effectiveFrom: '2026-07-10',
      label: '은행 자체한도 적용',
      source: '가계대출 관리 정책'
    }
  ];
  let bankCompareSet = new Set();
  let bankAllProds   = [];
  let bankLoanCtx    = { loanEok: 0, loanInputEok: 0, bangMan: 0, years: 30 };
  let bankCurrentPage = 1;
  let bankSortBy     = 'rate';
  let bankMajorFirst = false;

  function toggleMrtg(val, btn) {
    const idx = bankFilter.mrtg.indexOf(val);
    if (idx >= 0) { if (bankFilter.mrtg.length > 1) { bankFilter.mrtg.splice(idx,1); btn.classList.remove('active'); } }
    else { bankFilter.mrtg.push(val); btn.classList.add('active'); }
  }
  function toggleRate(val, btn) {
    const idx = bankFilter.rate.indexOf(val);
    if (idx >= 0) { if (bankFilter.rate.length > 1) { bankFilter.rate.splice(idx,1); btn.classList.remove('active'); } }
    else { bankFilter.rate.push(val); btn.classList.add('active'); }
    updateBankCalc(); // 금리방식 변경 시 DSR 스트레스 재계산
  }
  function toggleRpay(val, btn) {
    const idx = bankFilter.rpay.indexOf(val);
    if (idx >= 0) { if (bankFilter.rpay.length > 1) { bankFilter.rpay.splice(idx,1); btn.classList.remove('active'); } }
    else { bankFilter.rpay.push(val); btn.classList.add('active'); }
  }

  // 입력값은 절대 대신 고치지 않는다. 각 칸 아래 안내 줄은 항상 자리를 차지해서 폼이 위아래로 흔들리지 않는다.
  function updateBankCalc() {
    const price     = parseFloat(document.getElementById('bankPrice')?.value);
    const loanInput = document.getElementById('bankLoan');
    const loan      = parseFloat(loanInput?.value);
    const income    = parseFloat(document.getElementById('bankIncome')?.value);
    const years     = parseFloat(document.getElementById('bankYears')?.value) || 30;
    const badge     = document.getElementById('bankLtvBadge');
    const loanMsg   = document.getElementById('bankLoanMsg');
    const summary   = document.getElementById('bankLimitSummary');
    syncBankYearChips();

    if (!(price > 0) || !bankRegionKey) {
      if (badge) badge.textContent = '';
      if (loanMsg) {
        loanMsg.className = 'bank-field-hint';
        loanMsg.textContent = !bankRegionKey ? '지역과 주택가격을 넣으면 최대 한도를 알려드려요' : '주택가격을 넣으면 최대 한도를 알려드려요';
      }
      if (summary) summary.innerHTML = '';
      checkBankSearchBtn();
      return;
    }

    const ltvLimit   = getBankLtvLimit();
    const priceLimit = getBankPriceLimit(price);
    const ltvMaxLoan = Math.floor(price * ltvLimit) / 100;
    const maxLoan    = priceLimit === Infinity ? ltvMaxLoan : Math.min(ltvMaxLoan, priceLimit);
    const isCapped   = priceLimit < ltvMaxLoan;
    const ltvReason  = isCapped ? `고가주택 한도 ${priceLimit}억` : `LTV ${ltvLimit}%`;

    // DSR (대출 1억 초과 + 연소득 입력 시)
    const stressRate = getDsrStressRate();
    const dsrMax = income > 0 ? calcDsrMaxLoan(income, BANK_DSR_REFERENCE_RATE, years) : null;
    const dsrApplies = dsrMax != null && loan > 1;
    const finalMax = dsrApplies ? Math.min(maxLoan, dsrMax) : maxLoan;
    const overLimit = loan > 0 && loan > finalMax + 0.001;

    if (loanMsg) {
      if (overLimit) {
        loanMsg.className = 'bank-field-hint is-error';
        loanMsg.innerHTML = `최대 ${finalMax.toFixed(2).replace(/\.?0+$/, '')}억까지예요 <button type="button" class="bank-fit-btn" onclick="fitBankLoanToLimit(${finalMax})">최대로 맞추기</button>`;
      } else {
        loanMsg.className = 'bank-field-hint';
        loanMsg.textContent = `최대 ${maxLoan.toFixed(1)}억까지 (${ltvReason} 기준)`;
      }
    }

    if (badge) {
      if (loan > 0) {
        const ltv = Math.round((loan / price) * 100);
        badge.textContent = 'LTV ' + ltv + '%';
        badge.style.color = ltv > ltvLimit ? 'var(--red)' : 'var(--green)';
      } else {
        badge.textContent = '';
      }
    }

    // 한도 요약 — 버튼 바로 위 한 곳에서만 결론을 보여준다
    if (summary) {
      const fmt = value => `${value.toFixed(2).replace(/\.?0+$/, '')}억`;
      const dsrLine = dsrMax == null
        ? '<span>DSR 한도</span><strong class="is-muted">연소득을 넣으면 계산해요</strong>'
        : loan > 0 && loan <= 1
          ? '<span>DSR 한도</span><strong class="is-muted">대출 1억 이하라 적용 안 돼요</strong>'
          : `<span>DSR 한도</span><strong>${fmt(dsrMax)}</strong><small>연소득 40% · 금리 ${BANK_DSR_REFERENCE_RATE}%${stressRate > 0 ? `+스트레스 ${stressRate}%` : ''}</small>`;
      const verdict = !(loan > 0) ? ''
        : overLimit
          ? `<div class="bank-limit-verdict is-over">입력한 ${fmt(loan)}은 한도 ${fmt(finalMax)}을 넘어요</div>`
          : `<div class="bank-limit-verdict is-ok">입력한 ${fmt(loan)}은 한도 안이에요</div>`;
      summary.innerHTML = `
        <div class="bank-limit-row"><span>LTV 한도</span><strong>${fmt(maxLoan)}</strong><small>${ltvReason}</small></div>
        <div class="bank-limit-row">${dsrLine}</div>
        ${verdict}`;
    }

    checkBankSearchBtn();
  }

  // ── DSR 초과 확인 팝업 ──
  let _dsrPendingProceed = null; // 조회 계속 진행용 콜백
  let _dsrMaxForReenter  = 0;   // 재입력 시 자동 세팅할 금액

  function showDsrConfirm(dsrMax, loanVal, onProceed) {
    const overlay = document.getElementById('dsrConfirmOverlay');
    const desc    = document.getElementById('dsrConfirmDesc');
    if (!overlay || !desc) { onProceed(); return; }
    _dsrPendingProceed = onProceed;
    _dsrMaxForReenter  = dsrMax;
    desc.innerHTML = `입력하신 대출금액 <strong>${loanVal.toFixed(1)}억</strong>이 약식 DSR 계산 기준 최대 <strong>${dsrMax.toFixed(2)}억</strong>을 초과해요.<br><small style="color:var(--label3);font-size:11px">무대출 가정 · 참고용 수치이며 실제와 다를 수 있어요</small>`;
    overlay.style.display = 'flex';
    requestAnimationFrame(() => overlay.classList.add('open'));
  }

  function closeDsrConfirm() {
    const overlay = document.getElementById('dsrConfirmOverlay');
    if (!overlay) return;
    overlay.classList.remove('open');
    setTimeout(() => { overlay.style.display = 'none'; }, 300);
  }

  function dsrConfirmProceed() {
    closeDsrConfirm();
    if (_dsrPendingProceed) { _dsrPendingProceed(); _dsrPendingProceed = null; }
  }

  function dsrConfirmReenter() {
    closeDsrConfirm();
    const loanEl = document.getElementById('bankLoan');
    if (loanEl && _dsrMaxForReenter > 0) {
      // 소수점 1자리 내림으로 세팅 — 반올림으로 한도 초과 방지
      loanEl.value = (Math.floor(_dsrMaxForReenter * 10) / 10).toFixed(1);
      updateBankCalc();
    }
    _dsrPendingProceed = null;
  }

  // ── 시중대출 API 조회 ──
  async function searchBankLoans() {
    const price     = parseFloat(document.getElementById('bankPrice')?.value);
    const loanInput = parseFloat(document.getElementById('bankLoan')?.value);
    const years     = parseFloat(document.getElementById('bankYears')?.value) || 30;
    const area      = document.getElementById('bankResultArea');

    if (!price || !loanInput) {
      area.innerHTML = '<div class="result-tagline grey-border">주택가격과 대출금액을 입력해주세요.</div>';
      return;
    }

    // DSR 초과 여부 확인 (연소득 입력 + 대출 1억 초과 시)
    const income = parseFloat(document.getElementById('bankIncome')?.value);
    if (income > 0 && loanInput > 1) {
      const loanYears = years > 0 ? years : 30;
      const dsrMax    = calcDsrMaxLoan(income, BANK_DSR_REFERENCE_RATE, loanYears);
      if (loanInput > dsrMax + 0.001) {
        showDsrConfirm(dsrMax, loanInput, () => _doSearchBankLoans(price, loanInput, years, area));
        return;
      }
    }

    _doSearchBankLoans(price, loanInput, years, area);
  }

  async function _doSearchBankLoans(price, loanInput, years, area) {

    // 방공제 차감
    const bangMan  = getBangAmount(); // 만원
    const bangEok  = bangMan / 10000; // 억원
    const netLoan  = Math.max(loanInput - bangEok, 0);

    bankCompareSet.clear();
    bankBangBanner = '';
    updateCompareBar();

    area.innerHTML = `
      <div class="fetch-loader">
        <div class="fetch-loader-title">금리 정보를 불러오는 중...</div>
        <div class="fetch-progress-track">
          <div class="fetch-progress-fill"></div>
        </div>
        <div class="fetch-loader-sub" id="fetchProgress">은행권 조회 중</div>
      </div>`;

    try {
      const sectors = [
        { code: '020000', label: '은행권' },
        { code: '030300', label: '저축은행' }
      ];
      let allBase = [], allOptions = [];

      for (const s of sectors) {
        const prog = document.getElementById('fetchProgress');
        if (prog) prog.textContent = `${s.label} 조회 중...`;

        let page = 1;
        let safeguard = 0;
        while (safeguard++ < 20) {
          const res = await fetch(`/.netlify/functions/mortgage?sector=${s.code}&page=${page}`);

          // ── 에러 코드 처리 ──
          if (res.status === 429) {
            area.innerHTML = `
              <div class="result-group">
                <div style="text-align:center;padding:16px 0">
                  <div style="font-size:28px;margin-bottom:10px">⚠️</div>
                  <div style="font-size:15px;font-weight:600;color:var(--label1);margin-bottom:6px">오늘 조회 한도를 초과했어요</div>
                  <div style="font-size:13px;color:var(--label3);line-height:1.6">금융감독원 API의 일일 조회 한도(10,000건)에<br>도달했습니다. 내일 다시 시도해주세요.</div>
                </div>
              </div>`;
            return;
          }
          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.message || `서버 오류 (${res.status})`);
          }

          const data = await res.json();
          allBase    = allBase.concat(data.baseList    || []);
          allOptions = allOptions.concat(data.optionList || []);
          if (prog) prog.textContent = `${s.label} 조회 중... (${page}/${data.maxPage || '?'}페이지)`;
          if (!data.hasMore) break;
          page++;
        }
      }

      // netLoan(방공제 차감액)으로 월납입 계산, bangMan 정보도 전달
      bankLoanCtx = { loanEok: netLoan, loanInputEok: loanInput, bangMan, years };
      renderBankResults({ baseList: allBase, optionList: allOptions }, netLoan, years, loanInput, bangMan);

    } catch (e) {
      area.innerHTML = `<div class="result-tagline grey-border">데이터를 불러오지 못했습니다.<br><small style="color:var(--label3)">${e.message}</small></div>`;
    }
  }

  const BANK_PAGE_SIZE = 10;

  let bankBangBanner = ''; // 방공제 배너 HTML (renderBankPage에서 사용)

  function renderBankResults(data, loanEok, years, loanInputEok, bangMan) {
    const area = document.getElementById('bankResultArea');
    const { baseList, optionList } = data;

    // 방공제 배너 — renderBankPage에서도 접근 가능하도록 외부 변수에 저장
    bankBangBanner = (bangMan > 0 && loanInputEok > loanEok) ? `
      <div style="display:flex;align-items:center;gap:8px;padding:10px 14px;background:rgba(255,214,10,0.07);border:1px solid rgba(255,214,10,0.2);border-radius:10px;margin-bottom:14px">
        <span style="font-size:16px">🔒</span>
        <div style="font-size:12px;color:rgba(255,214,10,0.8);line-height:1.5">
          방공제 <strong style="color:var(--yellow)">${bangMan.toLocaleString()}만원</strong> 차감 적용
          &nbsp;·&nbsp; ${loanInputEok.toFixed(1)}억 → <strong style="color:#fff">${loanEok.toFixed(2)}억</strong> 기준으로 월납입 계산
        </div>
      </div>` : '';

    const baseMap = {};
    baseList.forEach(b => { baseMap[b.fin_co_no + '_' + b.fin_prdt_cd] = b; });

    const filtered = optionList.filter(o => {
      const mrtgOk = bankFilter.mrtg.includes(o.mrtg_type);
      const rateOk = bankFilter.rate.includes(o.lend_rate_type);
      const rpayOk = bankFilter.rpay.includes(o.rpay_type);
      return mrtgOk && rateOk && rpayOk && o.lend_rate_min > 0;
    });

    if (!filtered.length) {
      area.innerHTML = '<div class="result-tagline grey-border">조건에 맞는 상품이 없습니다. 필터를 조정해보세요.</div>';
      return;
    }

    const prodMap = {};
    filtered.forEach(o => {
      const key = o.fin_co_no + '_' + o.fin_prdt_cd;
      if (!prodMap[key]) prodMap[key] = { key, base: baseMap[key], options: [] };
      prodMap[key].options.push(o);
    });

    const prods = Object.values(prodMap)
      .filter(p => p.base)
      .sort((a, b) => {
        const minA = Math.min(...a.options.map(o => o.lend_rate_min));
        const minB = Math.min(...b.options.map(o => o.lend_rate_min));
        return minA - minB;
      });

    bankAllProds = prods;
    bankCurrentPage = 1;
    bankSortBy = 'rate';
    bankMajorFirst = false;
    renderBankPage(loanEok, years);
    persistLatestCalculation('bank', collectBankCalculation());

    // 힌트 플로팅 표시
    showCompareHint();
  }

  // ── 주요은행 필터 ──
  const MAJOR_BANKS = ['KB국민은행', '국민은행', '우리은행', '신한은행', 'KEB하나은행', 'NH농협은행'];

  function getBankOperationalLimit(bankName) {
    const normalized = String(bankName || '').replace(/\s+/g, '');
    return BANK_OPERATIONAL_LIMITS.find(rule => {
      const names = [rule.bankName, ...(rule.aliases || [])];
      return names.some(name => normalized.includes(String(name).replace(/\s+/g, '')));
    }) || null;
  }

  function bankOperationalLimitHtml(bankName) {
    const rule = getBankOperationalLimit(bankName);
    if (!rule) return '';
    const requestedLoan = bankLoanCtx.loanInputEok || bankLoanCtx.loanEok || 0;
    const isOverLimit = requestedLoan > rule.maxLoanEok + 0.001;
    const toneClass = isOverLimit ? ' is-warning' : ' is-safe';
    const desc = isOverLimit
      ? `입력 금액 ${requestedLoan.toFixed(1)}억은 현재 ${bankName} 자체 취급한도 ${rule.maxLoanEok}억을 초과해 실제 진행이 어려울 수 있어요.`
      : `입력 금액은 ${bankName} 자체 취급한도 ${rule.maxLoanEok}억 이내예요.`;
    return `
      <div class="bank-operational-limit${toneClass}">
        <div class="bank-operational-limit-top">
          <span class="bank-operational-limit-badge">${rule.label}</span>
          <span class="bank-operational-limit-date">${rule.effectiveFrom} 기준</span>
        </div>
        <div class="bank-operational-limit-desc">${desc}</div>
      </div>
    `;
  }

  function toggleMajorFirst() {
    bankMajorFirst = !bankMajorFirst;
    bankCurrentPage = 1;
    renderBankPage(bankLoanCtx.loanEok, bankLoanCtx.years, true);
  }

  function setBankSort(val) {
    bankSortBy = val;
    renderBankPage(bankLoanCtx.loanEok, bankLoanCtx.years, true);
  }

  function renderBankPage(loanEok, years, noAnimate) {
    const area    = document.getElementById('bankResultArea');
    const loanWon = loanEok * 100000000;
    const n       = years * 12;

    // 월납입 계산 + 정렬용 캐싱
    let prods = bankAllProds.map(p => {
      const avgRate = p.options.reduce((s, o) => s + (o.lend_rate_avg || o.lend_rate_min || 0), 0) / p.options.length;
      const r       = avgRate / 12 / 100;
      const monthly = r > 0 ? Math.round((loanWon * r * Math.pow(1+r,n)) / (Math.pow(1+r,n)-1)) : 0;
      return { ...p, _minRate: Math.min(...p.options.map(o => o.lend_rate_min)), _monthly: monthly };
    });

    if (bankSortBy === 'rate') {
      prods.sort((a, b) => a._minRate - b._minRate);
    } else {
      prods.sort((a, b) => (a._monthly || Infinity) - (b._monthly || Infinity));
    }

    if (bankMajorFirst) {
      const majors = prods.filter(p => MAJOR_BANKS.includes(p.base.kor_co_nm));
      const others = prods.filter(p => !MAJOR_BANKS.includes(p.base.kor_co_nm));
      prods = [...majors, ...others];
    }

    const cards = prods.map((p, i) => {
      const b          = p.base;
      const minRate    = p._minRate;
      const maxRate    = Math.max(...p.options.map(o => o.lend_rate_max));
      const monthly    = p._monthly;
      const monthlyStr = monthly > 0 ? Math.round(monthly/10000).toLocaleString() + '만원/월' : '-';
      const rateTypes  = [...new Set(p.options.map(o => o.lend_rate_type_nm))].join(' · ');
      const rpayTypes  = [...new Set(p.options.map(o => o.rpay_type_nm))].join(' · ');
      const isOnline   = b.join_way && (b.join_way.includes('인터넷') || b.join_way.includes('스마트폰'));

      const rankBadge = i === 0
        ? `<span style="font-size:10px;padding:2px 7px;border-radius:20px;background:rgba(255,107,157,0.15);color:#ff6b9d;font-weight:700">${bankSortBy==='rate'?'최저금리':'최저납입'}</span>`
        : i === 1
        ? '<span style="font-size:10px;padding:2px 7px;border-radius:20px;background:var(--accent-dim);color:var(--accent);font-weight:700">2위</span>'
        : i === 2
        ? '<span style="font-size:10px;padding:2px 7px;border-radius:20px;background:var(--green-dim);color:var(--green);font-weight:700">3위</span>'
        : '';

      const isChecked = bankCompareSet.has(p.key);
      const operationalLimit = getBankOperationalLimit(b.kor_co_nm);
      const operationalBadge = operationalLimit
        ? `<span class="bank-operational-chip">${operationalLimit.maxLoanEok}억 한도</span>`
        : '';
      const operationalNotice = bankOperationalLimitHtml(b.kor_co_nm);

      // 상세 정보 필드
      const erlyRpayFee = b.erly_rpay_fee || '-';
      const loanInciExpn = b.loan_inci_expn || '-';
      const dlyRate  = b.dly_rate  || '-';
      const loanLmt  = b.loan_lmt  || '-';
      const joinWay  = b.join_way  || '-';

      return `
        <div class="result-group bank-card${noAnimate ? '' : ' card-animate'}" id="bcard-${i}" style="margin-bottom:8px${noAnimate ? '' : `;animation-delay:${i * 0.05}s`}">
          <div style="display:flex;align-items:flex-start;gap:10px;margin-bottom:8px">
            <div class="compare-check${isChecked?' checked':''}" id="chk-${i}" onclick="toggleCompare('${p.key}',${i})">
              ${icon('check', 12)}
            </div>
            <div style="flex:1;min-width:0">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:3px">
                ${rankBadge}
                <span style="font-weight:700;font-size:15px">${b.kor_co_nm}</span>
                ${isOnline?'<span style="font-size:10px;padding:2px 6px;border-radius:4px;background:rgba(10,132,255,0.12);color:var(--accent)">앱/인터넷</span>':''}
                ${operationalBadge}
              </div>
              <div style="font-size:12px;color:var(--label3)">${b.fin_prdt_nm}</div>
            </div>
          </div>
          ${operationalNotice}
          <div class="rate-limit-row" style="margin-bottom:8px">
            <div class="info-pill">
              <span class="info-pill-label">금리 범위</span>
              <span class="info-pill-val blue">${minRate.toFixed(2)} ~ ${maxRate.toFixed(2)}%</span>
            </div>
            <div class="info-pill">
              <span class="info-pill-label">월납입 추정</span>
              <span class="info-pill-val">${monthlyStr}</span>
            </div>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center">
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <span style="font-size:11px;color:var(--label3)">${rateTypes}</span>
              <span style="font-size:11px;color:var(--label3)">·</span>
              <span style="font-size:11px;color:var(--label3)">${rpayTypes}</span>
            </div>
            <button onclick="toggleBankDetail('detail-${i}')" id="detailBtn-${i}"
              style="flex-shrink:0;background:var(--bg4);border:none;border-radius:8px;padding:4px 10px;font-size:11px;color:var(--label2);cursor:pointer;font-family:inherit;margin-left:8px">
              상세 ${icon('chevronDown', 12)}
            </button>
          </div>
          <div class="bank-detail-panel" id="detail-${i}">
            <div class="bank-detail-inner">
              <div class="bank-detail-row">
                <div class="bank-detail-label">중도상환수수료</div>
                <div class="bank-detail-val">${erlyRpayFee}</div>
              </div>
              <div class="bank-detail-row">
                <div class="bank-detail-label">연체이자율</div>
                <div class="bank-detail-val">${dlyRate}</div>
              </div>
              <div class="bank-detail-row">
                <div class="bank-detail-label">대출한도</div>
                <div class="bank-detail-val">${loanLmt}</div>
              </div>
              <div class="bank-detail-row">
                <div class="bank-detail-label">대출 부대비용</div>
                <div class="bank-detail-val">${loanInciExpn}</div>
              </div>
              <div class="bank-detail-row">
                <div class="bank-detail-label">가입방법</div>
                <div class="bank-detail-val">${joinWay}</div>
              </div>
            </div>
          </div>
        </div>`;
    }).join('');

    const sortBar = `
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;gap:8px">
        <div style="display:flex;gap:4px">
          <button onclick="setBankSort('rate')" style="padding:6px 12px;border-radius:20px;border:1.5px solid ${bankSortBy==='rate'?'var(--accent)':'var(--separator)'};background:${bankSortBy==='rate'?'var(--accent-dim)':'var(--bg3)'};color:${bankSortBy==='rate'?'var(--accent)':'var(--label2)'};font-family:inherit;font-size:12px;font-weight:${bankSortBy==='rate'?'700':'400'};cursor:pointer">금리 낮은 순</button>
          <button onclick="setBankSort('monthly')" style="padding:6px 12px;border-radius:20px;border:1.5px solid ${bankSortBy==='monthly'?'var(--accent)':'var(--separator)'};background:${bankSortBy==='monthly'?'var(--accent-dim)':'var(--bg3)'};color:${bankSortBy==='monthly'?'var(--accent)':'var(--label2)'};font-family:inherit;font-size:12px;font-weight:${bankSortBy==='monthly'?'700':'400'};cursor:pointer">월납입 낮은 순</button>
        </div>
        <button onclick="toggleMajorFirst()" style="display:flex;align-items:center;gap:5px;padding:6px 10px;border-radius:20px;border:1.5px solid ${bankMajorFirst?'var(--accent)':'var(--separator)'};background:${bankMajorFirst?'var(--accent-dim)':'var(--bg3)'};color:${bankMajorFirst?'var(--accent)':'var(--label3)'};font-family:inherit;font-size:11px;font-weight:${bankMajorFirst?'700':'400'};cursor:pointer;white-space:nowrap">
          🏦 주요은행 먼저
        </button>
      </div>
      <div style="font-size:11px;color:var(--label3);margin-bottom:12px">※ 전월 취급 평균금리 기준 · 실제 금리는 심사 후 결정됩니다</div>`;

    const bankPriceEok = parseFloat(document.getElementById('bankPrice')?.value) || 0;
    const bankBarHtml  = bankPriceEok > 0 ? loanRatioBarHtml('bank', loanEok, bankPriceEok, 'var(--accent)') : '';

    area.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
        <div class="group-label" style="margin-bottom:0">총 ${prods.length}개 상품</div>
        ${typeof buildSaveResultButtonHtml === 'function' ? buildSaveResultButtonHtml('saveCurrentBankResult').replace('save-result-btn', 'save-result-btn is-compact').replace('이 결과 저장하기', '저장') : ''}
      </div>
      ${bankBangBanner}
      ${bankBarHtml}
      ${sortBar}
      ${cards}
      <div class="result-spacer"></div>
      ${bankNoticeHtml()}
    `;

    if (bankPriceEok > 0) {
      requestAnimationFrame(() => animateLoanBar('bank', loanEok, bankPriceEok));
    }
  }

  function bankGoPage() {} // unused

  // ── 힌트 플로팅 ──
  let _hintDismissed = false;
  function showCompareHint() {
    if (_hintDismissed) return;
    let hint = document.getElementById('compareHint');
    if (!hint) {
      hint = document.createElement('div');
      hint.id = 'compareHint';
      hint.className = 'compare-hint';
      hint.innerHTML = `<div class="compare-hint-bubble">☑️ 카드를 <span>체크</span>하면 상품을 비교할 수 있어요</div>`;
      document.querySelector('.app').appendChild(hint);
    }
    // compareBar가 이미 표시 중이면 스킵
    const bar = document.getElementById('compareBar');
    if (bar && parseFloat(bar.style.opacity) > 0) return;

    requestAnimationFrame(() => hint.classList.add('visible'));
    // 자동 숨김 없음 — 체크 시에만 사라짐
  }

  function hideCompareHint() {
    _hintDismissed = true;
    const hint = document.getElementById('compareHint');
    if (hint) hint.classList.remove('visible');
  }

  function toggleBankDetail(id) {
    const el  = document.getElementById(id);
    const idx = id.split('-')[1];
    const btn = document.getElementById('detailBtn-' + idx);
    if (!el) return;
    const open = el.classList.toggle('open');
    if (btn) btn.innerHTML = open ? '상세 ' + icon('chevronDown', 12) : '상세 ' + icon('chevronDown', 12);
  }

  // ── 비교 체크 토글 ──
  function toggleCompare(key, idx) {
    haptic(8);
    const chk = document.getElementById('chk-' + idx);
    if (bankCompareSet.has(key)) {
      bankCompareSet.delete(key);
      chk && chk.classList.remove('checked');
    } else {
      if (bankCompareSet.size >= 3) {
        // 최대 3개 알림
        chk.style.animation = 'shake 0.3s';
        setTimeout(() => chk && (chk.style.animation = ''), 300);
        return;
      }
      bankCompareSet.add(key);
      chk && chk.classList.add('checked');
    }
    updateCompareBar();
  }

  // ── 하단 비교 바 업데이트 ──
  function updateCompareBar() {
    let bar = document.getElementById('compareBar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'compareBar';
      bar.className = 'compare-bar';
      document.querySelector('.app').appendChild(bar);
    }
    const cnt = bankCompareSet.size;

    if (cnt === 0) {
      bar.style.transform = 'translateY(100%)';
      bar.style.opacity   = '0';
      return;
    }

    // 첫 체크 시 힌트 영구 숨김
    hideCompareHint();

    if (cnt < 2) {
      bar.style.transform = 'translateY(0)';
      bar.style.opacity   = '1';
      bar.innerHTML = `<span style="font-size:14px;font-weight:500;color:rgba(255,255,255,0.8)">${cnt}개 선택됨 · 1개 더 선택하면 비교 가능</span>`;
      return;
    }

    bar.style.transform = 'translateY(0)';
    bar.style.opacity   = '1';
    bar.innerHTML = `
      <button onclick="resetCompare()" style="background:rgba(255,255,255,0.15);border:none;border-radius:10px;padding:8px 12px;font-size:13px;font-weight:500;color:#fff;cursor:pointer;font-family:inherit">${icon('x', 13)} 초기화</button>
      <span style="font-size:14px;font-weight:600;color:#fff">${cnt}개 선택됨</span>
      <button onclick="showComparePanel()" style="background:#fff;color:var(--accent);border:none;border-radius:10px;padding:8px 18px;font-size:14px;font-weight:700;cursor:pointer;font-family:inherit;letter-spacing:-0.3px">비교하기 ${icon('chevronRight', 13)}</button>
    `;
  }

  // ── 비교 체크 전체 초기화 ──
  function resetCompare() {
    bankCompareSet.clear();
    // 카드 체크박스 UI 모두 해제
    document.querySelectorAll('.compare-check.checked').forEach(el => el.classList.remove('checked'));
    updateCompareBar();
  }

  // ── 비교 패널 ──
  function showComparePanel() {
    const selected = bankAllProds.filter(p => bankCompareSet.has(p.key));
    if (!selected.length) return;

    const { loanEok, years } = bankLoanCtx;
    const loanWon = loanEok * 100000000;
    const n       = years * 12;

    const cols = selected.map(p => {
      const b        = p.base;
      const minRate  = Math.min(...p.options.map(o => o.lend_rate_min));
      const maxRate  = Math.max(...p.options.map(o => o.lend_rate_max));
      const avgRate  = p.options.reduce((s, o) => s + (o.lend_rate_avg || o.lend_rate_min || 0), 0) / p.options.length;
      const r        = avgRate / 12 / 100;
      const monthly  = r > 0 ? Math.round((loanWon * r * Math.pow(1+r,n)) / (Math.pow(1+r,n)-1)) : 0;
      const monthlyStr = monthly > 0 ? Math.round(monthly/10000).toLocaleString() + '만원' : '-';
      const rateTypes  = [...new Set(p.options.map(o => o.lend_rate_type_nm))].join('<br>');
      const rpayTypes  = [...new Set(p.options.map(o => o.rpay_type_nm))].join('<br>');
      const isOnline   = b.join_way && (b.join_way.includes('인터넷') || b.join_way.includes('스마트폰'));
      const erlyRpayFee  = b.erly_rpay_fee  || '-';
      const loanInciExpn = b.loan_inci_expn || '-';
      const dlyRate      = b.dly_rate       || '-';
      const loanLmt      = b.loan_lmt       || '-';
      return { b, minRate, maxRate, avgRate, monthly, monthlyStr, rateTypes, rpayTypes, isOnline, erlyRpayFee, loanInciExpn, dlyRate, loanLmt };
    });

    const minRateVal   = Math.min(...cols.map(c => c.minRate));
    const minMonthly   = Math.min(...cols.map(c => c.monthly));

    // 열 너비: 2개 50/50, 3개 33/33/33
    const colPct       = cols.length === 2 ? '50%' : '33.33%';
    const gridCols     = cols.map(() => colPct).join(' ');

    const colHeaders = cols.map(c => `
      <div class="cmp-col-head">
        <div style="font-size:13px;font-weight:700;color:var(--label1);word-break:keep-all;line-height:1.4">${c.b.kor_co_nm}</div>
        <div style="font-size:10px;color:var(--label3);margin-top:3px;line-height:1.4;word-break:break-all;overflow-wrap:break-word">${c.b.fin_prdt_nm}</div>
      </div>`).join('');

    const rows = [
      {
        label: '금리 범위',
        vals: cols.map(c => {
          const color = c.minRate === minRateVal ? '#ff6b9d' : 'var(--accent)';
          return `<div style="font-weight:700;color:${color};line-height:1.8;font-size:14px">
            <div>${c.minRate.toFixed(2)}%</div>
            <div>${c.maxRate.toFixed(2)}%</div>
          </div>`;
        })
      },
      {
        label: '전월<br>평균금리',
        vals: cols.map(c => `<span style="font-size:13px">${c.avgRate.toFixed(2)}%</span>`)
      },
      {
        label: `<span style="font-size:12px;font-weight:600;color:var(--label2);line-height:1.4">월납입액<br>추정</span><br><span style="font-size:10px;color:var(--label3);font-weight:400">${loanEok.toFixed(2)}억 ${years}년</span>`,
        vals: cols.map(c => `<span style="font-size:15px;font-weight:700;color:${c.monthly === minMonthly ? 'var(--green)' : 'var(--label1)'}">${c.monthlyStr}</span>`)
      },
      {
        label: '금리<br>방식',
        vals: cols.map(c => `<span style="font-size:12px">${c.rateTypes}</span>`)
      },
      {
        label: '상환<br>방식',
        vals: cols.map(c => `<span style="font-size:12px">${c.rpayTypes}</span>`)
      },
      {
        label: '온라인<br>가입',
        vals: cols.map(c => c.isOnline
          ? '<span style="color:var(--green);font-size:13px">✓ 가능</span>'
          : '<span style="color:var(--label3);font-size:13px">－</span>')
      },
      {
        label: '중도상환<br>수수료',
        vals: cols.map(c => `<span style="font-size:11px;color:var(--label2);line-height:1.6;text-align:left;display:block">${c.erlyRpayFee}</span>`)
      },
      {
        label: '연체<br>이자율',
        vals: cols.map(c => `<span style="font-size:11px;color:var(--label2);line-height:1.6;text-align:left;display:block">${c.dlyRate}</span>`)
      },
      {
        label: '대출<br>한도',
        vals: cols.map(c => `<span style="font-size:11px;color:var(--label2);line-height:1.6;text-align:left;display:block">${c.loanLmt}</span>`)
      },
      {
        label: '부대<br>비용',
        vals: cols.map(c => `<span style="font-size:11px;color:var(--label2);line-height:1.6;text-align:left;display:block">${c.loanInciExpn}</span>`)
      }
    ];

    let panel = document.getElementById('comparePanel');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'comparePanel';
      panel.className = 'compare-panel';
      document.querySelector('.app').appendChild(panel);
    }
    panel.innerHTML = `
      <div class="compare-panel-inner">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;flex-shrink:0">
          <div style="font-size:17px;font-weight:700">상품 비교</div>
          <button onclick="closeComparePanel()" style="background:var(--bg4);border:none;border-radius:8px;padding:6px 14px;color:var(--label2);font-size:13px;cursor:pointer;font-family:inherit">닫기</button>
        </div>
        <div style="display:flex;gap:0;margin-bottom:2px">
          <div style="width:56px;flex-shrink:0"></div>
          <div style="flex:1;min-width:0;display:grid;grid-template-columns:${gridCols};gap:2px">${colHeaders}</div>
        </div>
        ${rows.map(row => `
        <div style="display:flex;gap:0;margin-bottom:2px">
          <div class="cmp-row-label">${row.label}</div>
          <div style="flex:1;min-width:0;display:grid;grid-template-columns:${gridCols};gap:2px">
            ${row.vals.map(v => `<div class="cmp-col-val">${v}</div>`).join('')}
          </div>
        </div>`).join('')}
        <div style="font-size:11px;color:var(--label3);margin-top:16px;line-height:1.6">
          ※ 월납입은 원리금균등 방식 · 전월평균금리 기준 약식 계산값으로 실제와 다를 수 있습니다.<br>
          ※ 실제 금리 및 한도는 해당 금융회사에 직접 문의하세요.
        </div>
      </div>
    `;
    panel.style.display = 'flex';
    requestAnimationFrame(() => panel.classList.add('open'));
  }

  function closeComparePanel() {
    const panel = document.getElementById('comparePanel');
    if (!panel) return;
    panel.classList.remove('open');
    setTimeout(() => {
      panel.style.display = 'none';
      // 선택된 상품이 있으면 compareBar 다시 표시
      updateCompareBar();
    }, 300);
  }

  // ── 한도 포맷 ──
  function formatLimit(eok) {
    const totalMan = Math.round(eok * 10000);
    const eokPart  = Math.floor(totalMan / 10000);
    const manPart  = totalMan % 10000;
    if (manPart === 0) return `${eokPart}억원`;
    return `${eokPart}억 ${manPart.toLocaleString()}만원`;
  }

  // ── 월납입액 계산 ──
  function calcMonthly(principal, annualRate, method, years) {
    const P = principal;
    const r = annualRate / 12 / 100;
    const n = (years || 40) * 12;
    if (method === 'equal-principal') {
      // 체감식(원금균등): 1회차 = 원금/n + 잔액이자 → 매월 감소
      return (P / n) + (P * r);
    } else if (method === 'annuity') {
      // 원리금균등: 매월 동일
      return (P * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
    } else {
      // 체증식: 매월 원금 상환액이 d씩 증가 (d = a, 초회원금 = a)
      // a = 2P / (n*(n+1)),  1회차 납입 = a + P*r → 매월 증가
      const a = 2 * P / (n * (n + 1));
      return a + P * r;
    }
  }

  function formatWon(won) {
    return Math.round(won).toLocaleString() + '원';
  }

  function getMotionMs(varName, fallback) {
    const raw = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
    if (!raw) return fallback;
    if (raw.endsWith('ms')) return parseFloat(raw) || fallback;
    if (raw.endsWith('s')) return (parseFloat(raw) || 0) * 1000 || fallback;
    return parseFloat(raw) || fallback;
  }

  function shouldReduceMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function setAnimatedAmount(el, nextValue, formatter) {
    if (!el || typeof formatter !== 'function') return;
    const target = Math.round(Number(nextValue) || 0);
    const current = Number(el.dataset.motionValue || 0);
    const threshold = Number(getComputedStyle(document.documentElement).getPropertyValue('--motion-count-threshold').trim()) || 10000;

    if (shouldReduceMotion() || Math.abs(target - current) < threshold || !window.requestAnimationFrame) {
      el.dataset.motionValue = String(target);
      el.textContent = formatter(target);
      return;
    }

    if (el.dataset.motionFrame) {
      cancelAnimationFrame(Number(el.dataset.motionFrame));
    }

    const minDuration = getMotionMs('--motion-count-min', 200);
    const maxDuration = getMotionMs('--motion-count-max', 600);
    const distance = Math.abs(target - current);
    const duration = Math.max(minDuration, Math.min(maxDuration, distance / 2500));
    const start = performance.now();
    el.classList.add('motion-counting');

    const tick = now => {
      const progress = Math.min(1, (now - start) / duration);
      const value = Math.round(current + (target - current) * easeOutCubic(progress));
      el.textContent = formatter(value);
      if (progress < 1) {
        el.dataset.motionFrame = String(requestAnimationFrame(tick));
      } else {
        el.dataset.motionValue = String(target);
        el.classList.remove('motion-counting');
        delete el.dataset.motionFrame;
      }
    };

    el.dataset.motionFrame = String(requestAnimationFrame(tick));
  }

  function formatLimitWon(won) {
    return formatLimit(won / 100000000);
  }

  function formatTaxWon(won) {
    const value = Math.max(0, Math.round(Number(won) || 0));
    if (value >= 100000000) return formatLimitWon(value);
    const manwon = Math.round(value / 10000);
    return `${manwon.toLocaleString()}만원`;
  }

  function getTaxHomeCountFromHouse(house) {
    if (house === '1주택이상') return 2;
    return 1;
  }

  function getTaxRegulatedArea(region) {
    return region === '규제지역' || region === '투기과열' || region === '조정대상';
  }

  // Quotes belong to the purchase, not to a specific loan product.
  const purchaseCostQuotes = { brokerage: null, registration: null, other: null };

  function getResultPurchaseCosts(priceEok, acquisition) {
    return window.RealEstateTax.calculatePurchaseCosts({
      priceEok, acquisition: acquisition?.total || 0, ...purchaseCostQuotes,
    });
  }

  function buildResultTaxSummaryHtml(card) {
    const tax = window.RealEstateTax;
    if (!tax || !card) return '';
    const priceEok = Number(card.dataset.limitPrice || card.dataset.bogeumPrice || card.dataset.didimdolPrice || card.dataset.newbornPrice || 0);
    const barWrap = getLimitLoanBar(card);
    const loanEok = Number(barWrap?.dataset.loanBarLoan || 0);
    if (!(priceEok > 0)) return '';

    const house = card.dataset.limitHouse || card.dataset.bogeumHouse || card.dataset.didimdolHouse || card.dataset.newbornHouse || '';
    const region = card.dataset.limitRegion || card.dataset.bogeumRegion || card.dataset.didimdolRegion || card.dataset.newbornRegion || '';
    const acquisition = tax.calculateAcquisitionTax({
      priceEok,
      homeCount: getTaxHomeCountFromHouse(house),
      isRegulatedArea: getTaxRegulatedArea(region),
      isFirstHome: house === '생애최초',
      isOver85: false,
    });
    const capitalEok = Math.max(0, priceEok - loanEok);
    const costs = getResultPurchaseCosts(priceEok, acquisition);
    const totalPrepareEok = capitalEok + costs.total / 100000000;

    return `
      <div class="result-tax-summary" data-result-tax-summary>
        <div class="result-tax-summary-head">
          <span>부대비용 포함 예상 필요 자금</span>
          <strong data-tax-total-prepare>${formatLimit(totalPrepareEok)}</strong>
        </div>
        <div class="result-tax-summary-grid">
          <div>
            <span>예상 취득세 등</span>
            <strong data-tax-acquisition-total>${formatTaxWon(acquisition.total)}</strong>
          </div>
          <div>
            <span>중개보수 · VAT 포함 예산</span>
            <strong data-purchase-brokerage>${formatTaxWon(costs.brokerage)}</strong>
          </div>
          <div><span>법무사 · 등기 기본 예산</span><strong data-purchase-registration>${formatTaxWon(costs.registration)}</strong></div>
          <div><span>이사 · 기타 기본 예산</span><strong data-purchase-other>${formatTaxWon(costs.other)}</strong></div>
        </div>
        <p>주택가격 − 선택 대출금 + 부대비용이에요. 취득세는 전용 85㎡ 이하 기준${acquisition.firstHomeRelief > 0 ? `이고 생애최초 감면 ${formatTaxWon(acquisition.firstHomeRelief)}을 반영했으며` : '이며'}, 법무사·등기 50만원과 이사·기타 100만원을 기본 예산으로 포함했어요.</p>
        <button type="button" class="purchase-cost-edit" onclick="openResultTaxInfoSheet(this)">부대비용 확인 · 견적 입력</button>
      </div>`;
  }

  function mountResultTaxSummaries(root) {
    const scope = root || document;
    scope.querySelectorAll('[data-result-tax-summary]').forEach(node => node.remove());
    const activePane = scope.querySelector('.tab-pane3.active, .tab-pane.active');
    const card = activePane?.querySelector('.limit-detail-card[data-limit-product]')
      || scope.querySelector('.limit-detail-card[data-limit-product]');
    const html = buildResultTaxSummaryHtml(card);
    const rateSection = activePane?.querySelector('.rate-calc-section[data-uid]')
      || scope.querySelector('.rate-calc-section[data-uid]');
    const resultCard = rateSection?.querySelector('.rate-calc-card--result');
    if (html && resultCard) {
      resultCard.insertAdjacentHTML('beforeend', html);
    }
  }

  function updateResultTaxSummaries(root) {
    const scope = root || document;
    const summary = scope.querySelector('[data-result-tax-summary]');
    const context = getActiveResultTaxContext();
    if (!summary || !context) return;
    const activePane = scope.querySelector('.tab-pane3.active, .tab-pane.active');
    const rateSection = activePane?.querySelector('.rate-calc-section[data-uid]');
    const resultCard = rateSection?.querySelector('.rate-calc-card--result');
    if (resultCard && summary.parentElement !== resultCard) {
      const mapCta = resultCard.querySelector('.map-result-cta');
      if (mapCta) resultCard.insertBefore(summary, mapCta);
      else resultCard.insertAdjacentElement('beforeend', summary);
    }
    const { acquisition, costs, requiredEok } = context;
    const brokerageEl = summary.querySelector('[data-purchase-brokerage]');
    const registrationEl = summary.querySelector('[data-purchase-registration]');
    const otherEl = summary.querySelector('[data-purchase-other]');
    const totalEl = summary.querySelector('[data-tax-total-prepare]');
    const acquisitionEl = summary.querySelector('[data-tax-acquisition-total]');
    if (totalEl) totalEl.textContent = formatLimit(requiredEok);
    if (acquisitionEl) acquisitionEl.textContent = formatTaxWon(acquisition.total);
    if (brokerageEl) brokerageEl.textContent = formatTaxWon(costs.brokerage);
    if (registrationEl) registrationEl.textContent = formatTaxWon(costs.registration);
    if (otherEl) otherEl.textContent = formatTaxWon(costs.other);
  }

  function getAcquisitionTaxForResultCard(card, priceEok) {
    const tax = window.RealEstateTax;
    if (!tax || !card || !(priceEok > 0)) return null;
    const house = card.dataset.limitHouse || card.dataset.bogeumHouse || card.dataset.didimdolHouse || card.dataset.newbornHouse || '';
    const region = card.dataset.limitRegion || card.dataset.bogeumRegion || card.dataset.didimdolRegion || card.dataset.newbornRegion || '';
    return tax.calculateAcquisitionTax({
      priceEok,
      homeCount: getTaxHomeCountFromHouse(house),
      isRegulatedArea: getTaxRegulatedArea(region),
      isFirstHome: house === '생애최초',
      isOver85: false,
    });
  }


  // ── 대출/자기자금 비율 바 ──
  function loanRatioBarHtml(uid, loanEok, priceEok, loanColor) {
    const loanPct    = priceEok > 0 ? Math.min(100, Math.max(0, (loanEok / priceEok) * 100)) : 0;
    const capitalEok = Math.max(0, priceEok - loanEok);
    const capitalPct = Math.round(100 - loanPct);
    return `<div class="loan-ratio-bar-wrap" id="bar-wrap-${uid}" data-loan-bar-uid="${uid}" data-loan-bar-loan="${loanEok}" data-loan-bar-price="${priceEok}" data-loan-bar-color="${loanColor}">
      <div class="loan-ratio-bar-title">주택가격 대비 구성</div>
      <div class="loan-ratio-bar">
        <div class="loan-ratio-bar-loan" id="bar-loan-${uid}" style="width:0%;background:${loanColor}"></div>
      </div>
      <div class="loan-ratio-labels">
        <div class="loan-ratio-label">
          <div class="loan-ratio-label-dot" style="background:${loanColor}"></div>
          <span>대출 <strong class="bar-label-loan">${formatLimit(loanEok)}</strong> (${Math.round(loanPct)}%)</span>
        </div>
        <div class="loan-ratio-label" style="text-align:right">
          <div class="loan-ratio-label-dot" style="background:rgba(255,255,255,0.2)"></div>
          <span>자기자금 <strong class="bar-label-cap">${formatLimit(capitalEok)}</strong> (${capitalPct}%)</span>
        </div>
      </div>
    </div>`;
  }

  function animateLoanBar(uid, loanEok, priceEok) {
    const wrap = document.getElementById('bar-wrap-' + uid);
    if (!wrap) return;
    wrap.dataset.loanBarLoan = String(loanEok);
    wrap.dataset.loanBarPrice = String(priceEok);
    const loanPct    = priceEok > 0 ? Math.min(100, Math.max(0, (loanEok / priceEok) * 100)) : 0;
    const capitalEok = Math.max(0, priceEok - loanEok);
    const loanBar = document.getElementById('bar-loan-' + uid);
    if (loanBar) loanBar.style.width = loanPct + '%';
    const labels = wrap.querySelectorAll('.loan-ratio-label > span');
    if (labels[0]) labels[0].innerHTML = `대출 <strong class="bar-label-loan">${formatLimit(loanEok)}</strong> (${Math.round(loanPct)}%)`;
    if (labels[1]) labels[1].innerHTML = `자기자금 <strong class="bar-label-cap">${formatLimit(capitalEok)}</strong> (${Math.round(100 - loanPct)}%)`;
    updateResultTaxSummaries();
    updateResultFloatingSummary();
  }

  function loanAmountControlHtml(uid, principalWon, colorCls) {
    const maxEok = Math.max(0, principalWon / 100000000);
    const maxLabel = formatLimit(maxEok);
    return `<div class="loan-amount-control ${colorCls}" data-loan-amount-control>
      <div class="loan-amount-control-head">
        <div class="loan-amount-control-copy">
          <div class="loan-amount-control-label">선택 대출금액</div>
        </div>
        <strong id="loan-amount-val-${uid}" data-motion-value="${Math.round(principalWon)}" data-motion-target="${Math.round(principalWon)}">${maxLabel}</strong>
      </div>
      <input class="loan-amount-range" id="loan-amount-${uid}" type="range" min="0" max="${maxEok.toFixed(2)}" step="0.01" value="${maxEok.toFixed(2)}" data-max-eok="${maxEok.toFixed(4)}" data-touched="0" oninput="handleLoanAmountInput('${uid}')" onchange="handleLoanAmountInput('${uid}')">
      <div class="loan-amount-control-foot">
        <span>0원</span>
        <span class="loan-amount-foot-right">
          <span id="loan-amount-ltv-${uid}">현재 LTV</span>
          <span id="loan-amount-max-${uid}">최대 ${maxLabel}</span>
        </span>
      </div>
    </div>`;
  }

  function getActiveRepayMethod(uid) {
    const tabs = document.getElementById('tabs-' + uid);
    let method = 'annuity';
    if (tabs) {
      const activeTab = tabs.querySelector('.repay-method-tab.active-blue, .repay-method-tab.active-green, .repay-method-tab.active-nb');
      if (activeTab?.id?.includes('equal-principal')) method = 'equal-principal';
      else if (activeTab?.id?.includes('increasing')) method = 'increasing';
    }
    return method;
  }

  function getSelectedLoanPrincipal(uid, fallbackWon) {
    const range = document.getElementById('loan-amount-' + uid);
    if (!range) return Math.max(0, fallbackWon || 0);
    const eok = parseFloat(range.value || 0);
    return Math.max(0, eok * 100000000);
  }

  function getRateLimitCard(rateSection) {
    if (!rateSection) return null;
    return rateSection.closest('.loan-result-flow')?.querySelector('.limit-detail-card') || rateSection.closest('.limit-detail-card');
  }

  function getLimitRateSection(card) {
    if (!card) return null;
    return card.closest('.loan-result-flow')?.querySelector('.rate-calc-section[data-uid]') || card.querySelector('.rate-calc-section[data-uid]');
  }

  function getLimitLoanBar(card) {
    if (!card) return null;
    return card.querySelector('.loan-ratio-bar-wrap') || card.closest('.loan-result-flow')?.querySelector('.loan-ratio-bar-wrap');
  }

  function updateLoanAmountControlUi(uid, maxPrincipalWon, selectedPrincipalWon) {
    const range = document.getElementById('loan-amount-' + uid);
    const valueEl = document.getElementById('loan-amount-val-' + uid);
    const maxEl = document.getElementById('loan-amount-max-' + uid);
    const ltvEl = document.getElementById('loan-amount-ltv-' + uid);
    const control = range?.closest('[data-loan-amount-control]');
    const card = getRateLimitCard(range?.closest('.rate-calc-section'));
    if (!range) return selectedPrincipalWon;

    const maxEok = Math.max(0, maxPrincipalWon / 100000000);
    const selectedEok = Math.max(0, Math.min(maxEok, selectedPrincipalWon / 100000000));
    range.max = maxEok.toFixed(2);
    range.dataset.maxEok = maxEok.toFixed(4);
    range.value = selectedEok.toFixed(2);
    const pct = maxEok > 0 ? Math.min(100, Math.max(0, (selectedEok / maxEok) * 100)) : 0;
    range.style.setProperty('--loan-amount-pct', pct + '%');
    if (control) control.style.setProperty('--loan-amount-pct', pct + '%');
    let priceEok = 0;
    if (card) {
      card.dataset.maxSelectableLoanEok = maxEok.toFixed(4);
      card.dataset.selectedLoanEok = selectedEok.toFixed(4);
      priceEok = Number(card.dataset.limitPrice || card.dataset.bogeumPrice || card.dataset.didimdolPrice || card.dataset.newbornPrice || 0);
    }
    if (valueEl) {
      const selectedWon = Math.round(selectedEok * 100000000);
      valueEl.dataset.motionTarget = String(selectedWon);
      setAnimatedAmount(valueEl, selectedWon, formatLimitWon);
    }
    if (ltvEl) ltvEl.textContent = priceEok > 0 ? '현재 LTV ' + Math.round((selectedEok / priceEok) * 100) + '%' : '현재 LTV';
    if (maxEl) maxEl.textContent = '최대 ' + formatLimit(maxEok);
    return selectedEok * 100000000;
  }

  function syncLoanAmountControl(uid, maxPrincipalWon, options) {
    const range = document.getElementById('loan-amount-' + uid);
    if (!range) return Math.max(0, maxPrincipalWon || 0);
    const maxWon = Math.max(0, maxPrincipalWon || 0);
    const touched = range.dataset.touched === '1';
    const shouldPreserve = options && options.preserve && touched;
    const currentWon = getSelectedLoanPrincipal(uid, maxWon);
    const selectedWon = shouldPreserve ? Math.min(currentWon, maxWon) : maxWon;
    return updateLoanAmountControlUi(uid, maxWon, selectedWon);
  }

  function refreshSelectedLoanMonthly(uid) {
    const amtEl = document.getElementById('mc-amt-' + uid);
    if (!amtEl) return;
    const selectedPrincipal = getSelectedLoanPrincipal(uid, parseFloat(amtEl.dataset.principal || 0));
    const finalRate = parseFloat(document.getElementById('rs-final-' + uid)?.textContent || 0);
    const years = parseInt(document.getElementById('yr-' + uid)?.value || 30, 10) || 30;
    const method = getActiveRepayMethod(uid);
    amtEl.dataset.principal = String(selectedPrincipal);
    if (selectedPrincipal > 0 && finalRate > 0) {
      const amt = calcMonthly(selectedPrincipal, finalRate, method, years);
      amtEl.dataset.motionTarget = String(Math.round(amt));
      setAnimatedAmount(amtEl, amt, formatWon);
    } else {
      amtEl.dataset.motionTarget = '0';
      amtEl.textContent = '—';
    }

    const rateSection = document.querySelector('.rate-calc-section[data-uid="' + uid + '"]');
    const card = getRateLimitCard(rateSection);
    const priceEok = Number(card?.dataset.limitPrice || card?.dataset.bogeumPrice || card?.dataset.didimdolPrice || card?.dataset.newbornPrice || 0);
    animateLoanBar(uid, selectedPrincipal / 100000000, priceEok);
  }

  function handleLoanAmountInput(uid) {
    const range = document.getElementById('loan-amount-' + uid);
    if (!range) return;
    range.dataset.touched = '1';
    const maxWon = Math.max(0, parseFloat(range.dataset.maxEok || range.max || 0) * 100000000);
    const selectedWon = updateLoanAmountControlUi(uid, maxWon, getSelectedLoanPrincipal(uid, maxWon));
    const amtEl = document.getElementById('mc-amt-' + uid);
    if (amtEl) amtEl.dataset.principal = String(selectedWon);
    refreshSelectedLoanMonthly(uid);
  }

  window.handleLoanAmountInput = handleLoanAmountInput;

  function resultFloatingSummaryHtml() {
    return `<div class="result-floating-summary" id="resultFloatingSummary" aria-live="polite">
      <div class="result-floating-summary-glow" aria-hidden="true"></div>
      <div class="result-floating-summary-head">
        <span>집값 기준</span>
        <strong id="resultFloatPrice" data-motion-value="0" data-motion-target="0">—</strong>
      </div>
      <div class="result-floating-summary-bar" aria-hidden="true">
        <span class="result-floating-summary-bar-loan" id="resultFloatLoanBar"></span>
        <span class="result-floating-summary-bar-capital" id="resultFloatCapitalBar"></span>
      </div>
      <div class="result-floating-summary-grid">
        <div class="result-floating-summary-item">
          <span>선택 대출</span>
          <strong id="resultFloatLimit" data-motion-value="0" data-motion-target="0">—</strong>
        </div>
        <div class="result-floating-summary-item">
          <button class="result-floating-summary-label-compact" type="button" onclick="openResultTaxInfoSheet(this)" aria-expanded="false">필요 자금<span class="result-floating-summary-info-dot">i</span></button>
          <strong id="resultFloatCapital" data-motion-value="0" data-motion-target="0">—</strong>
        </div>
        <div class="result-floating-summary-item">
          <span>첫 달 납입액</span>
          <strong id="resultFloatMonthly" data-motion-value="0" data-motion-target="0">—</strong>
        </div>
      </div>
    </div>`;
  }

  function getActiveResultPane() {
    return document.querySelector('.tab-pane.active, .tab-pane3.active') || document.getElementById('resultContent');
  }

  function updateResultFloatingSummary() {
    syncResultConclusionCards();
    const summary = document.getElementById('resultFloatingSummary');
    if (!summary) return;
    const pane = getActiveResultPane();
    const rateSection = pane?.querySelector('.rate-calc-section[data-uid]') || document.querySelector('.rate-calc-section[data-uid]');
    if (!rateSection) {
      summary.hidden = true;
      return;
    }

    const uid = rateSection.dataset.uid;
    const colorCls = rateSection.dataset.color || 'blue';
    const summaryAccent = colorCls === 'green' ? 'var(--green)' : colorCls === 'nb' ? '#ff6b9d' : 'var(--accent)';
    summary.style.setProperty('--result-summary-accent', summaryAccent);
    const card = getRateLimitCard(rateSection);
    const monthlyEl = document.getElementById('mc-amt-' + uid);
    const principalWon = Number(monthlyEl?.dataset.principal || 0);
    const priceEok = Number(card?.dataset.limitPrice || card?.dataset.bogeumPrice || card?.dataset.didimdolPrice || card?.dataset.newbornPrice || 0);
    const limitEok = principalWon > 0 ? principalWon / 100000000 : 0;
    const capitalEok = Math.max(0, priceEok - limitEok);
    const acquisitionTax = getAcquisitionTaxForResultCard(card, priceEok);
    const requiredCapitalEok = capitalEok + getResultPurchaseCosts(priceEok, acquisitionTax).total / 100000000;

    const priceEl = document.getElementById('resultFloatPrice');
    const limitEl = document.getElementById('resultFloatLimit');
    const capitalEl = document.getElementById('resultFloatCapital');
    const monthlyOutEl = document.getElementById('resultFloatMonthly');
    const loanBarEl = document.getElementById('resultFloatLoanBar');
    const capitalBarEl = document.getElementById('resultFloatCapitalBar');
    const loanPct = priceEok > 0 ? Math.min(100, Math.max(0, (limitEok / priceEok) * 100)) : 0;
    const priceWon = Math.round(priceEok * 100000000);
    const limitWon = Math.round(limitEok * 100000000);
    const capitalWon = Math.round(requiredCapitalEok * 100000000);
    if (priceEl) {
      priceEl.dataset.motionTarget = String(priceWon);
      if (priceWon > 0) setAnimatedAmount(priceEl, priceWon, formatLimitWon);
      else { priceEl.dataset.motionValue = '0'; priceEl.textContent = '—'; }
    }
    if (limitEl) {
      limitEl.dataset.motionTarget = String(limitWon);
      if (limitWon > 0) setAnimatedAmount(limitEl, limitWon, formatLimitWon);
      else { limitEl.dataset.motionValue = '0'; limitEl.textContent = '—'; }
    }
    if (capitalEl) {
      capitalEl.dataset.motionTarget = String(capitalWon);
      if (priceEok > 0) setAnimatedAmount(capitalEl, capitalWon, formatLimitWon);
      else { capitalEl.dataset.motionValue = '0'; capitalEl.textContent = '—'; }
    }
    if (loanBarEl) loanBarEl.style.width = loanPct + '%';
    if (capitalBarEl) capitalBarEl.style.width = Math.max(0, 100 - loanPct) + '%';
    const monthlyTarget = Number(monthlyEl?.dataset.motionTarget || 0);
    if (monthlyOutEl) {
      monthlyOutEl.dataset.motionTarget = String(Math.round(monthlyTarget));
      if (monthlyTarget > 0) setAnimatedAmount(monthlyOutEl, monthlyTarget, formatWon);
      else { monthlyOutEl.dataset.motionValue = '0'; monthlyOutEl.textContent = monthlyEl?.textContent?.trim() || '—'; }
    }
    summary.hidden = false;
  }


  // ══ 결과 화면 요약 레이아웃 ══
  // 렌더된 결과 DOM은 그대로 두고(모든 id·data 속성·갱신 함수 유지), 상단에 결론 카드를 붙이고
  // 상세 영역은 같은 부모 안에서 <details>로 감싸 접어 둔다. 값은 기존 요소에서 읽어 온다.
  const RESULT_PRODUCT_NAMES = { blue: '디딤돌 대출', green: '보금자리론', nb: '신생아 디딤돌' };
  const RESULT_PRODUCT_ACCENTS = { blue: 'var(--accent)', green: 'var(--green)', nb: '#ff6b9d' };

  function formatManwonShort(won) {
    const manwon = Math.round((Number(won) || 0) / 10000);
    return manwon > 0 ? manwon.toLocaleString() + '만원' : '—';
  }

  function getResultFlowContainer(flow) {
    return flow.closest('.tab-pane, .tab-pane3') || flow.parentElement;
  }

  function wrapInResultFold(parent, nodes, foldKey, title) {
    const movable = nodes.filter(Boolean);
    if (!parent || !movable.length) return null;
    const fold = document.createElement('details');
    fold.className = 'result-fold';
    fold.dataset.fold = foldKey;
    fold.innerHTML = '<summary class="result-fold-summary">'
      + '<span class="result-fold-copy"><span class="result-fold-title">' + title + '</span>'
      + '<span class="result-fold-sub" data-fold-sub></span></span>'
      + '<span class="result-fold-chevron">' + icon('chevronDown', 16) + '</span></summary>'
      + '<div class="result-fold-body"></div>';
    parent.insertBefore(fold, movable[0]);
    const body = fold.querySelector('.result-fold-body');
    movable.forEach(node => body.appendChild(node));
    return fold;
  }

  function readResultFlowValues(flow) {
    const rateSection = flow.querySelector('.rate-calc-section[data-uid]');
    if (!rateSection) return null;
    const uid = rateSection.dataset.uid;
    const color = rateSection.dataset.color || 'blue';
    const card = getRateLimitCard(rateSection);
    const range = document.getElementById('loan-amount-' + uid);
    const monthlyEl = document.getElementById('mc-amt-' + uid);
    const maxEok = Number(range?.dataset.maxEok || range?.max || 0);
    const selectedWon = Number(monthlyEl?.dataset.principal || 0);
    const selectedEok = selectedWon > 0 ? selectedWon / 100000000 : 0;
    const priceEok = Number(card?.dataset.limitPrice || card?.dataset.bogeumPrice || card?.dataset.didimdolPrice || card?.dataset.newbornPrice || 0);
    const acquisition = getAcquisitionTaxForResultCard(card, priceEok);
    const requiredEok = Math.max(0, priceEok - selectedEok)
      + getResultPurchaseCosts(priceEok, acquisition).total / 100000000;
    const yearsText = document.getElementById('yr-val-' + uid)?.textContent?.trim() || '';
    const methodText = rateSection.querySelector('.repay-method-tab[class*="active"]')?.textContent?.trim() || '';
    return {
      uid, color, card, rateSection,
      name: RESULT_PRODUCT_NAMES[color] || '대출',
      finalRate: document.getElementById('rs-final-' + uid)?.textContent?.trim() || '—',
      prefText: document.getElementById('rs-pref-' + uid)?.textContent?.trim() || '',
      surchargeText: document.getElementById('rs-surcharge-' + uid)?.textContent?.trim() || '',
      maxEok, selectedEok, priceEok, requiredEok,
      monthlyWon: Number(monthlyEl?.dataset.motionTarget || 0),
      yearsText, methodText,
      limitNote: card?.querySelector('.limit-applied-note')?.textContent?.trim() || '',
    };
  }

  function resultConclusionCardHtml(color) {
    return `<div class="result-conclusion" data-result-conclusion style="--conclusion-accent:${RESULT_PRODUCT_ACCENTS[color] || 'var(--accent)'}">
      <div class="result-conclusion-head">
        <span class="result-conclusion-badge">${RESULT_PRODUCT_NAMES[color] || '대출'}</span>
        <span class="result-conclusion-caption">예상 대출 한도</span>
      </div>
      <div class="result-conclusion-amount" data-conclusion-limit>—</div>
      <div class="result-conclusion-grid">
        <div><span>적용 금리</span><strong data-conclusion-rate>—</strong></div>
        <div><span>첫 달 납입액</span><strong data-conclusion-monthly>—</strong></div>
        <div><span>필요 자금</span><strong data-conclusion-required>—</strong></div>
      </div>
      <div class="result-conclusion-note" data-conclusion-note hidden></div>
      <div class="result-conclusion-compare" data-conclusion-compare hidden></div>
    </div>`;
  }

  function enhanceResultLayout(root) {
    const scope = root || document.getElementById('resultContent');
    if (!scope) return;
    scope.querySelectorAll('.loan-result-flow').forEach(flow => {
      if (flow.dataset.summaryLayout === '1') return;
      const rateSection = flow.querySelector('.rate-calc-section[data-uid]');
      if (!rateSection) return;
      flow.dataset.summaryLayout = '1';
      const color = rateSection.dataset.color || 'blue';
      const container = getResultFlowContainer(flow);
      container.classList.add('has-result-conclusion');
      const hero = container.querySelector('.didimdol-hero, .bogeumjari-hero, .newborn-hero');
      const anchor = hero && hero.parentElement === container ? hero : flow;
      anchor.insertAdjacentHTML('beforebegin', resultConclusionCardHtml(color));
      container.querySelector('[data-result-conclusion]').dataset.flowUid = rateSection.dataset.uid;

      // 1) 한도 계산 근거: 한도 카드 안의 내용(사업자 소득 안내 버튼 제외)을 접는다.
      const limitCard = getRateLimitCard(rateSection);
      if (limitCard) {
        const nodes = Array.from(limitCard.children).filter(node => !node.classList.contains('income-profile-trigger'));
        wrapInResultFold(limitCard, nodes, 'limit', '한도 계산 근거');
        limitCard.classList.add('is-folded-card');
      }
      // 2) 금리 조건: 우대·가산금리 카드 전체를 접는다.
      const conditionsCard = rateSection.querySelector('.rate-calc-card--conditions');
      if (conditionsCard) wrapInResultFold(conditionsCard, Array.from(conditionsCard.children), 'rate', '금리 조건 바꿔보기');
      // 3) 대출금액·기간·상환방식: 부대비용 요약과 단지 찾기 버튼은 펼친 채로 둔다.
      const resultCard = rateSection.querySelector('.rate-calc-card--result');
      if (resultCard) {
        const nodes = Array.from(resultCard.children).filter(node =>
          !node.matches('[data-result-tax-summary], .map-result-cta'));
        wrapInResultFold(resultCard, nodes, 'amount', '대출금액 · 기간 · 상환방식 바꿔보기');
        // 접힌 영역과 부대비용 요약이 한 카드처럼 보이지 않도록 카드 배경을 둘로 나눈다(DOM 위치는 그대로).
        resultCard.classList.add('is-split-card');
      }
    });
    syncResultConclusionCards();
    observeResultConclusionVisibility(scope);
  }

  // 결론 카드가 화면에 보이는 동안에는 같은 숫자를 보여주는 하단 요약 바를 숨긴다.
  var resultConclusionObserver = null;
  function observeResultConclusionVisibility(scope) {
    if (resultConclusionObserver) resultConclusionObserver.disconnect();
    if (typeof IntersectionObserver !== 'function') return;
    const visible = new Set();
    resultConclusionObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting && entry.target.offsetParent !== null) visible.add(entry.target);
        else visible.delete(entry.target);
      });
      document.body.classList.toggle('result-conclusion-in-view', visible.size > 0);
    }, { threshold: 0.35 });
    scope.querySelectorAll('[data-result-conclusion]').forEach(card => resultConclusionObserver.observe(card));
  }

  function syncResultConclusionCards() {
    const cards = Array.from(document.querySelectorAll('[data-result-conclusion]'));
    if (!cards.length) return;
    const flows = Array.from(document.querySelectorAll('.loan-result-flow[data-summary-layout="1"]'));
    const valuesByUid = new Map();
    flows.forEach(flow => {
      const values = readResultFlowValues(flow);
      if (values) valuesByUid.set(values.uid, { ...values, flow });
    });

    cards.forEach(cardEl => {
      const values = valuesByUid.get(cardEl.dataset.flowUid);
      if (!values) return;
      const setText = (sel, text) => { const el = cardEl.querySelector(sel); if (el) el.textContent = text; };
      setText('[data-conclusion-limit]', values.maxEok > 0 ? formatLimit(values.maxEok) : '—');
      setText('[data-conclusion-rate]', values.finalRate);
      setText('[data-conclusion-monthly]', values.monthlyWon > 0 ? formatManwonShort(values.monthlyWon) : '—');
      setText('[data-conclusion-required]', values.priceEok > 0 ? formatLimit(values.requiredEok) : '—');
      const note = cardEl.querySelector('[data-conclusion-note]');
      if (note) {
        const partial = values.selectedEok > 0 && values.maxEok > 0 && values.selectedEok < values.maxEok - 0.0001;
        note.hidden = !partial;
        note.textContent = partial ? `납입액·필요 자금은 선택한 대출금 ${formatLimit(values.selectedEok)} 기준이에요.` : '';
      }

      // 다른 상품 한 줄 비교 (탭이 있을 때만)
      const compare = cardEl.querySelector('[data-conclusion-compare]');
      const others = Array.from(valuesByUid.values()).filter(other => other.uid !== values.uid);
      if (compare) {
        compare.hidden = !others.length;
        compare.innerHTML = others.map(other => {
          const pane = other.flow.closest('.tab-pane, .tab-pane3');
          const tabKey = pane ? pane.id.replace(/^pane3?-/, '') : '';
          const handler = pane?.classList.contains('tab-pane3') ? 'switchTab3' : 'switchTab';
          return `<button type="button" class="result-conclusion-compare-row" onclick="${handler}('${tabKey}');resetResultScroll()">
            <span class="result-conclusion-compare-name">${other.name}</span>
            <span class="result-conclusion-compare-val">${other.maxEok > 0 ? formatLimit(other.maxEok) : '—'} · ${other.finalRate} · 월 ${formatManwonShort(other.monthlyWon)}</span>
            <span class="result-conclusion-compare-go">${icon('chevronRight', 14)}</span>
          </button>`;
        }).join('');
      }

      // 접힌 영역 요약 문구
      const flowFolds = values.flow;
      const setSub = (key, text) => { const el = flowFolds.querySelector(`.result-fold[data-fold="${key}"] [data-fold-sub]`); if (el) el.textContent = text; };
      setSub('limit', values.limitNote || 'LTV · 상품 한도 · DTI · 방공제');
      const rateParts = [`최종 ${values.finalRate}`];
      if (values.prefText && !/^-?0\.00/.test(values.prefText.replace(/[^0-9.\-]/g, ''))) rateParts.push(`우대 ${values.prefText}`);
      if (values.surchargeText && /[1-9]/.test(values.surchargeText)) rateParts.push(`가산 ${values.surchargeText}`);
      setSub('rate', rateParts.join(' · '));
      setSub('amount', [values.selectedEok > 0 ? formatLimit(values.selectedEok) : '', values.yearsText, values.methodText].filter(Boolean).join(' · '));
    });
  }

  window.resetResultScroll = resetResultScroll;

  function mountResultFloatingSummary() {
    document.getElementById('resultFloatingSummary')?.remove();
    const app = document.querySelector('.app');
    if (!app) return;
    app.insertAdjacentHTML('beforeend', resultFloatingSummaryHtml());
  }

  function unmountResultFloatingSummary() {
    document.body.classList.remove('result-conclusion-in-view');
    if (resultConclusionObserver) { resultConclusionObserver.disconnect(); resultConclusionObserver = null; }
    document.getElementById('resultFloatingSummary')?.remove();
  }

  function restoreResultFloatingSummaryIfResult() {
    const resultContent = document.getElementById('resultContent');
    if (!resultContent || !resultContent.querySelector('.rate-calc-section[data-uid]')) return;
    mountResultFloatingSummary();
    updateResultFloatingSummary();
  }

  window.restoreResultFloatingSummaryIfResult = restoreResultFloatingSummaryIfResult;

  function openDtiInfoSheet(button) {
    const item = button?.closest('.limit-breakdown-item');
    const card = button?.closest('[data-limit-product]');
    const overlay = document.getElementById('dtiInfoOverlay');
    const sheet = document.getElementById('dtiInfoSheet');
    if (!item || !card || !overlay || !sheet) return;

    const copyEl = document.getElementById('dtiInfoCopy');
    const limitEl = document.getElementById('dtiInfoMetricLimit');
    const otherEl = document.getElementById('dtiInfoMetricOther');
    const beforeEl = document.getElementById('dtiInfoMetricBefore');
    const afterEl = document.getElementById('dtiInfoMetricAfter');
    const product = card.dataset.limitProduct || 'bogeumjari';
    const price = parseFloat(card.dataset.limitPrice || 0);
    const income = parseFloat(card.dataset.limitIncome || 0);
    const region = card.dataset.limitRegion || '';
    const house = card.dataset.limitHouse || '';
    const dtiLimitPct = product === 'didimdol' || product === 'newborn' ? 60 : getBogeumDtiLimit(region, house, income, price);
    const otherLoan = parseFloat(card.dataset.limitOtherLoan || 0);
    const ltvLimit = parseFloat(card.dataset.limitLtvLimit || 0);
    const maxLimit = parseFloat(card.dataset.limitMaxLimit || 0);
    const beforeLimit = Math.min(ltvLimit, maxLimit);
    const dtiLimitText = item.querySelector('[data-limit-dti]')?.textContent || '미반영';
    const afterLimit = card.querySelector('[data-limit-amount]')?.textContent || '—';
    const rateSection = getLimitRateSection(card);
    const sectionUid = rateSection?.dataset.uid || '';
    const years = parseInt(document.getElementById('yr-' + sectionUid)?.value || 30, 10) || 30;
    const annualRate = parseFloat((document.getElementById('rs-final-' + sectionUid)?.textContent || '').replace(/[^0-9.]/g, '')) || 0;
    let method = 'annuity';
    const activeTab = rateSection?.querySelector('.repay-method-tab.active-blue, .repay-method-tab.active-green, .repay-method-tab.active-nb');
    if (activeTab?.id) {
      if (activeTab.id.indexOf('equal-principal') !== -1) method = 'equal-principal';
      else if (activeTab.id.indexOf('increasing') !== -1) method = 'increasing';
    }
    const dtiLimitRaw = product === 'newborn'
      ? getNewbornDtiLoanLimitEok(income, otherLoan, annualRate, years, method)
      : product === 'didimdol'
        ? getDidimdolDtiLoanLimitEok(income, otherLoan, annualRate, years, method)
      : getBogeumDtiLoanLimitEok(income, price, region, house, otherLoan, annualRate, years, method);
    const appliedValue = Math.min(ltvLimit, maxLimit, Number.isFinite(dtiLimitRaw) ? dtiLimitRaw : Infinity);
    const appliedByDti = Number.isFinite(dtiLimitRaw) && appliedValue === dtiLimitRaw;
    const roomAdjusted = (product === 'didimdol' || product === 'newborn') && afterLimit !== formatLimit(appliedValue);
    let copy = `소득과 기타대출의 연간 이자 추정치를 반영한 DTI 기준 한도를 함께 계산하고 있어요. 현재는 DTI보다 LTV 또는 상품 최대한도가 먼저 적용돼 한도가 정해진 상태예요.`;
    if (appliedByDti) {
      copy = `현재 조건에서는 DTI ${dtiLimitPct}%를 넘지 않는 범위로 기본 한도가 ${formatLimit(beforeLimit)}에서 ${formatLimit(appliedValue)}로 조정돼요.`;
      if (roomAdjusted) {
        copy += ` 여기에 방공제가 함께 적용되면 화면에는 ${afterLimit}로 표시돼요.`;
      } else {
        copy += ` 입력한 기타대출의 연간 이자 추정치를 반영하면 ${formatLimit(beforeLimit)}이 아니라 ${afterLimit}까지 가능해요.`;
      }
    }

    if (!button.id) button.id = 'dti-info-trigger-' + Math.random().toString(36).slice(2, 8);
    if (copyEl) copyEl.textContent = copy;
    if (limitEl) limitEl.textContent = dtiLimitPct + '%';
    if (otherEl) otherEl.textContent = otherLoan > 0 ? '연 ' + otherLoan.toLocaleString() + '만원' : '없음';
    if (copyEl && otherLoan > 0) {
      copyEl.textContent += ` 기타대출 이자는 심사 기준처럼 실제 금리가 아니라 잔액에 연 ${DTI_OTHER_DEBT_RATE.toFixed(2)}%(한국은행 가계대출 평균금리 + 1%p)를 곱해 추정해요.`;
    }
    if (beforeEl) beforeEl.textContent = formatLimit(beforeLimit);
    if (afterEl) afterEl.textContent = afterLimit;
    overlay.style.display = 'block';
    sheet.style.display = 'flex';
    requestAnimationFrame(function() {
      overlay.classList.add('open');
      sheet.classList.add('open');
    });
    button.setAttribute('aria-expanded', 'true');
    sheet.dataset.triggerId = button.id || '';
  }

  function closeDtiInfoSheet() {
    const overlay = document.getElementById('dtiInfoOverlay');
    const sheet = document.getElementById('dtiInfoSheet');
    if (!overlay || !sheet) return;
    overlay.classList.remove('open');
    sheet.classList.remove('open');
    const triggerId = sheet.dataset.triggerId || '';
    const trigger = triggerId ? document.getElementById(triggerId) : null;
    if (trigger) trigger.setAttribute('aria-expanded', 'false');
    setTimeout(function() {
      overlay.style.display = 'none';
      sheet.style.display = 'none';
      delete sheet.dataset.triggerId;
    }, 220);
  }

  function getActiveResultTaxContext() {
    const pane = getActiveResultPane();
    const rateSection = pane?.querySelector('.rate-calc-section[data-uid]') || document.querySelector('.rate-calc-section[data-uid]');
    if (!rateSection) return null;
    const card = getRateLimitCard(rateSection);
    const monthlyEl = document.getElementById('mc-amt-' + rateSection.dataset.uid);
    const priceEok = Number(card?.dataset.limitPrice || card?.dataset.bogeumPrice || card?.dataset.didimdolPrice || card?.dataset.newbornPrice || 0);
    const limitEok = Number(monthlyEl?.dataset.principal || 0) / 100000000;
    if (!(priceEok > 0)) return null;
    const acquisition = getAcquisitionTaxForResultCard(card, priceEok);
    const capitalEok = Math.max(0, priceEok - Math.max(0, limitEok));
    const costs = getResultPurchaseCosts(priceEok, acquisition);
    const requiredEok = capitalEok + costs.total / 100000000;
    return { priceEok, limitEok, capitalEok, requiredEok, acquisition, costs };
  }

  function ensureResultTaxInfoSheet() {
    let overlay = document.getElementById('resultTaxInfoOverlay');
    let sheet = document.getElementById('resultTaxInfoSheet');
    if (overlay && sheet) return { overlay, sheet };
    const host = document.querySelector('.app') || document.body;
    overlay = document.createElement('div');
    overlay.id = 'resultTaxInfoOverlay';
    overlay.className = 'dti-sheet-overlay result-tax-info-overlay';
    overlay.setAttribute('onclick', 'closeResultTaxInfoSheet()');
    sheet = document.createElement('div');
    sheet.id = 'resultTaxInfoSheet';
    sheet.className = 'dti-sheet result-tax-info-sheet';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.innerHTML = ''
      + '<div class="dti-sheet-handle"></div>'
      + '<div class="dti-sheet-head">'
      + '<div class="dti-sheet-title-group"><div class="dti-sheet-kicker">매매 부대비용</div><div class="dti-sheet-title">실제로 준비할 자금</div></div>'
      + '<button class="dti-sheet-close" type="button" onclick="closeResultTaxInfoSheet()" aria-label="닫기">&times;</button>'
      + '</div>'
      + '<div class="dti-sheet-body">'
      + '<p class="dti-sheet-copy" id="resultTaxInfoCopy"></p>'
      + '<div class="dti-sheet-metrics result-tax-info-metrics">'
      + '<div class="dti-sheet-metric"><span class="dti-sheet-metric-label">예상 취득세 등</span><strong class="dti-sheet-metric-value" id="resultTaxInfoAcquisition">-</strong></div>'
      + '<div class="dti-sheet-metric"><span class="dti-sheet-metric-label">세율 기준</span><strong class="dti-sheet-metric-value" id="resultTaxInfoBasis">-</strong></div>'
      + '</div>'
      + '<div class="purchase-cost-inputs">'
      + '<label><span>중개보수 <small>VAT 포함 · 만원</small></span><input data-purchase-quote="brokerage" type="number" min="0" max="100000" step="0.01" inputmode="decimal"><em>매매가 기준 상한 예산을 기본으로 적용해요.</em></label>'
      + '<label><span>법무사 · 등기 관련 비용 <small>만원</small></span><input data-purchase-quote="registration" type="number" min="0" max="100000" step="0.01" inputmode="decimal"><em>평균적인 준비 예산 50만원을 기본으로 적용해요.</em></label>'
      + '<label><span>이사 · 기타 비용 <small>만원</small></span><input data-purchase-quote="other" type="number" min="0" max="100000" step="0.01" inputmode="decimal"><em>평균적인 준비 예산 100만원을 기본으로 적용해요.</em></label>'
      + '</div>'
      + '<ul class="result-tax-info-list">'
      + '<li>중개보수 기본값은 주택 매매 상한액에 VAT 10%를 더한 예산이에요. 실제 협의 금액·과세유형에 맞게 수정하세요. 비우면 기본값으로 돌아가요.</li>'
      + '<li>법무사·등기 비용은 50만원, 이사·기타 비용은 100만원을 기본 예산으로 넣었어요. 주택 규모·지역·시기와 실제 견적에 따라 수정하세요.</li>'
      + '<li>재산세와 종부세는 보유 중 따로 발생해요.</li>'
      + '<li>생애최초 감면, 면적, 주택 수, 중과 여부에 따라 실제 금액은 달라질 수 있어요.</li>'
      + '<li>확정 세액·대출 승인 금액이 아니며 계약 전 세무 담당자·법무사·은행의 견적을 확인하세요.</li>'
      + '</ul>'
      + '</div>';
    sheet.addEventListener('click', function(event) { event.stopPropagation(); });
    sheet.addEventListener('input', function(event) {
      const key = event.target.dataset.purchaseQuote;
      if (!Object.prototype.hasOwnProperty.call(purchaseCostQuotes, key)) return;
      if (event.target.value !== '' && !event.target.validity.valid) return;
      purchaseCostQuotes[key] = event.target.value === '' ? null : Math.round(Number(event.target.value) * 10000);
      updateResultTaxSummaries();
      updateResultFloatingSummary();
      updatePurchaseCostSheetTotal();
    });
    host.appendChild(overlay);
    host.appendChild(sheet);
    return { overlay, sheet };
  }

  function updatePurchaseCostSheetTotal() {
    const context = getActiveResultTaxContext();
    const copyEl = document.getElementById('resultTaxInfoCopy');
    if (context && copyEl) copyEl.textContent = `주택 자기자금 ${formatLimit(context.capitalEok)} + 부대비용 ${formatTaxWon(context.costs.total)} = 예상 필요 자금 ${formatLimit(context.requiredEok)}. 기본 예산은 실제 견적에 맞게 바꿀 수 있어요.`;
  }

  function openResultTaxInfoSheet(button) {
    const context = getActiveResultTaxContext();
    const parts = ensureResultTaxInfoSheet();
    if (!context || !parts) return;
    const acquisitionText = context.acquisition ? formatTaxWon(context.acquisition.total) : '미반영';
    const acquisitionEl = document.getElementById('resultTaxInfoAcquisition');
    const basisEl = document.getElementById('resultTaxInfoBasis');
    updatePurchaseCostSheetTotal();
    parts.sheet.querySelectorAll('[data-purchase-quote]').forEach(input => {
      const key = input.dataset.purchaseQuote;
      input.value = purchaseCostQuotes[key] == null ? String(context.costs[key] / 10000) : String(purchaseCostQuotes[key] / 10000);
      if (key === 'brokerage') input.placeholder = `기본 예산 ${(context.costs.brokerageCeiling * 1.1 / 10000).toFixed(2)}만원`;
    });
    if (acquisitionEl) acquisitionEl.textContent = acquisitionText;
    if (basisEl) basisEl.textContent = context.acquisition?.basisLabel || '-';
    if (button) {
      if (!button.id) button.id = 'result-tax-info-trigger-' + Math.random().toString(36).slice(2, 8);
      button.setAttribute('aria-expanded', 'true');
      parts.sheet.dataset.triggerId = button.id;
    }
    parts.overlay.style.display = 'block';
    parts.sheet.style.display = 'flex';
    requestAnimationFrame(function() {
      parts.overlay.classList.add('open');
      parts.sheet.classList.add('open');
    });
  }

  function closeResultTaxInfoSheet() {
    const overlay = document.getElementById('resultTaxInfoOverlay');
    const sheet = document.getElementById('resultTaxInfoSheet');
    if (!overlay || !sheet) return;
    overlay.classList.remove('open');
    sheet.classList.remove('open');
    const triggerId = sheet.dataset.triggerId || '';
    const trigger = triggerId ? document.getElementById(triggerId) : null;
    if (trigger) trigger.setAttribute('aria-expanded', 'false');
    setTimeout(function() {
      overlay.style.display = 'none';
      sheet.style.display = 'none';
      delete sheet.dataset.triggerId;
    }, 220);
  }

  window.openResultTaxInfoSheet = openResultTaxInfoSheet;
  window.closeResultTaxInfoSheet = closeResultTaxInfoSheet;

  // ══ 기금대출 금리 테이블 ══

  // 금리표는 loan-rates.js 한 곳에서 관리합니다 (서버 calc-loan.js와 공용).
  const {
    BOGEUM_REGULATED_SURCHARGE,
    NEWBORN_RATE_TABLE,
    ROOM_DEDUCTION_AMOUNTS,
    getBogeumBaseRate,
    getBogeumRegulationSurcharge,
    getBogeumRateLabel,
    getDidimdolBaseRate,
    getNewbornRate,
  } = window.LoanRates;

  // ── 우대금리 카드 HTML 헬퍼 ──
  function prefCardHtml(uid, pref, label, val, checked, colorCls, isExcl, exclGroup, extraAttrs) {
    const selClass = checked ? ' selected-' + colorCls : '';
    const checkSvg = icon('check', 10);
    const dataAttrs = isExcl
      ? 'data-excl="' + exclGroup + '" data-pref="' + pref + '"'
      : 'data-pref="' + pref + '"';
    return '<div class="rate-pref-card' + selClass + '" ' + dataAttrs + (extraAttrs ? ' ' + extraAttrs : '') + ' onclick="togglePrefCard(this,\'' + uid + '\',\'' + colorCls + '\',' + (isExcl?'true':'false') + ')">'
      + '<div class="rate-pref-card-check">' + checkSvg + '</div>'
      + '<span class="rate-pref-card-label">' + label + '</span>'
      + '<span class="rate-pref-card-val">' + val + '</span>'
      + '</div>';
  }

  // ── 우대금리 체크리스트 HTML 생성 ──
  function prefListHtml(uid, product, household, house, region) {
    const isNewlywed   = household === '신혼';
    const isFirstBuyer = house === '생애최초';
    const isLocal      = region === '지방';
    const c            = product === 'bogeumjari' ? 'green' : product === 'newborn' ? 'nb' : 'blue';
    const chevronSvg2 = icon('chevronDown', 16);
    const selectHtml = (uid2) => '<div class="rate-select-wrap">'
      + '<select data-pref-select onchange="recalcRate(\'' + uid2 + '\')">'
      + '<option value="0">청약저축 해당 없음</option>'
      + '<option value="0.3">5년↑ · 60회차↑  -0.3%p</option>'
      + '<option value="0.4">10년↑ · 120회차↑  -0.4%p</option>'
      + '<option value="0.5">15년↑ · 180회차↑  -0.5%p</option>'
      + '</select>'
      + '<span class="rate-select-chevron" style="color:var(--label3)">' + chevronSvg2 + '</span>'
      + '</div>';

    if (product === 'bogeumjari') {
      return '<div class="rate-pref-list" id="pref-' + uid + '">'
        + prefCardHtml(uid,'0.1','전자약정 및 전자등기','-0.1%p',false,c,false,'','data-pref-extra="electronic"')
        + prefCardHtml(uid,'0.1','저소득청년','-0.1%p',false,c,false,'')
        + prefCardHtml(uid,'0.3','신혼가구','-0.3%p',isNewlywed,c,true,'bogeum-family-' + uid,'data-optional-excl="true"')
        + prefCardHtml(uid,'0.2','신생아 출산가구','-0.2%p',false,c,true,'bogeum-family-' + uid,'data-optional-excl="true"')
        + prefCardHtml(uid,'0.5','다자녀가구 2자녀','-0.5%p',false,c,false,'')
        + prefCardHtml(uid,'0.7','다자녀가구 3자녀 이상','-0.7%p',false,c,false,'')
        + prefCardHtml(uid,'0.7','사회적 배려층 (한부모·장애인·다문화)','-0.7%p',false,c,false,'')
        + prefCardHtml(uid,'0.2','미분양관리지역 미분양 아파트','-0.2%p',false,c,false,'')
        + prefCardHtml(uid,'0.1','녹색건축물','-0.1%p',false,c,false,'')
        + prefCardHtml(uid,'1.0','전세사기피해자','-1.0%p',false,c,false,'')
        + '</div>'
        + '<div class="rate-pref-group-label">표시 기본금리는 u/t 기준 · 전자약정/전자등기 선택 시 아낌e 수준 -0.1%p · 규제지역 선택 시 ' + BOGEUM_REGULATED_SURCHARGE + '%p 가산 · 일반 우대 최대 1.0%p · 전자약정/전자등기 0.1%p 별도 중복 가능 · 최종금리 연 1.2% 이상</div>';
    }

    if (product === 'didimdol') {
      const exclItems = [
        { key:'한부모',   pref:'0.5', label:'한부모 가구 (연소득 6천 이하)' },
        { key:'다자녀',   pref:'0.7', label:'다자녀 가구 (3명↑)' },
        { key:'2자녀',    pref:'0.5', label:'2자녀 가구' },
        { key:'1자녀',    pref:'0.3', label:'1자녀 가구' },
        { key:'신혼생애', pref:'0.2', label:'다문화·장애인·신혼·생애최초' },
        { key:'none',     pref:'0.0', label:'해당 없음' },
      ];
      const exclHtml = exclItems.map(function(e) {
        const checked = (e.key==='신혼생애'&&(isNewlywed||isFirstBuyer)) || (e.key==='none'&&!isNewlywed&&!isFirstBuyer);
        return prefCardHtml(uid, e.pref, e.label, e.pref==='0.0'?'—':'-'+e.pref+'%p', checked, c, true, 'excl-'+uid);
      }).join('');

      return '<div class="rate-pref-group-label">이 중 1개만 선택돼요</div>'
        + '<div class="rate-pref-list" id="pref-excl-' + uid + '">' + exclHtml + '</div>'
        + '<div class="rate-pref-group-label">중복가능</div>'
        + '<div class="rate-pref-list" id="pref-' + uid + '">'
        + selectHtml(uid)
        + prefCardHtml(uid,'0.1','전자계약 체결 (국토부, ~26.12.31)','-0.1%p',false,c,false,'')
        + prefCardHtml(uid,'0.2','지방 소재 주택','-0.2%p',isLocal,c,false,'')
        + prefCardHtml(uid,'0.1','대출 30% 이하 신청','-0.1%p',false,c,false,'')
        + prefCardHtml(uid,'0.2','중도상환 40% 이상','-0.2%p',false,c,false,'')
        + prefCardHtml(uid,'0.2','지방 미분양 주택','-0.2%p',false,c,false,'')
        + '</div>'
        + '<div class="rate-pref-group-label">상한 0.5%p (다자녀 0.7%p) · 최저금리 1.2%</div>';
    }

    if (product === 'newborn') {
      return '<div class="rate-pref-list" id="pref-' + uid + '">'
        + selectHtml(uid)
        + prefCardHtml(uid,'0.2','추가 출산 자녀 1명당','-0.2%p',false,c,false,'')
        + prefCardHtml(uid,'0.1','미성년 자녀 (출생 2년 초과) 1명당','-0.1%p',false,c,false,'')
        + prefCardHtml(uid,'0.1','대출 30% 이하 신청','-0.1%p',false,c,false,'')
        + prefCardHtml(uid,'0.2','중도상환 40% 이상','-0.2%p',false,c,false,'')
        + prefCardHtml(uid,'0.2','지방 소재 주택','-0.2%p',isLocal,c,false,'')
        + prefCardHtml(uid,'0.2','지방 미분양 주택','-0.2%p',false,c,false,'')
        + '</div>'
        + '<div class="rate-pref-group-label">최종금리 연 1.2% 이상 · 우대금리 적용은 수탁은행 심사 후 결정</div>';
    }
    return '';
  }

  // ── 우대금리 상한 토스트 ──
  let _prefToastTimer = null;
  let _prefToastExitTimer = null;
  function showPrefToast() {
    const toast = document.getElementById('prefToast');
    if (!toast) return;
    if (_prefToastTimer) clearTimeout(_prefToastTimer);
    if (_prefToastExitTimer) clearTimeout(_prefToastExitTimer);

    const show = function() {
      toast.classList.add('show');
      _prefToastTimer = setTimeout(function() {
        toast.classList.remove('show');
      }, 3000);
    };

    if (toast.classList.contains('show')) {
      toast.classList.remove('show');
      _prefToastExitTimer = setTimeout(show, getMotionMs('--motion-toast-exit', 250));
      return;
    }

    show();
  }

  // ── 카드 클릭 핸들러 ──
  function isBogeumjariPrefSection(uid) {
    const section = document.getElementById('tabs-' + uid)?.closest('[data-color]');
    return section?.dataset.color === 'green';
  }

  function getBogeumjariRegularPrefTotal(uid) {
    let total = 0;
    const prefList = document.getElementById('pref-' + uid);
    if (prefList) {
      prefList.querySelectorAll('.rate-pref-card.selected-green').forEach(function(c) {
        if (c.dataset.prefExtra !== 'electronic') total += parseFloat(c.dataset.pref || 0);
      });
    }
    return Math.round(total * 100) / 100;
  }

  function togglePrefCard(card, uid, colorCls, isExcl) {
    if (isExcl) {
      const group = card.dataset.excl;
      const isOptionalExcl = card.dataset.optionalExcl === 'true';
      const wasSelected = card.classList.contains('selected-' + colorCls);
      if (isBogeumjariPrefSection(uid) && !wasSelected) {
        const addVal = card.dataset.prefExtra === 'electronic' ? 0 : parseFloat(card.dataset.pref || 0);
        if (Math.round((getBogeumjariRegularPrefTotal(uid) + addVal) * 100) / 100 > 1.0) {
          showPrefToast();
          return;
        }
      }
      document.querySelectorAll('[data-excl="' + group + '"]').forEach(function(c) {
        c.classList.remove('selected-blue','selected-green','selected-nb');
      });
      if (!isOptionalExcl || !wasSelected) card.classList.add('selected-' + colorCls);
    } else {
      const isBogeumjari = isBogeumjariPrefSection(uid);
      if (isBogeumjari) {
        const isCurrentlySelected = card.classList.contains('selected-' + colorCls);
        const addVal = card.dataset.prefExtra === 'electronic' ? 0 : parseFloat(card.dataset.pref || 0);
        if (!isCurrentlySelected && Math.round((getBogeumjariRegularPrefTotal(uid) + addVal) * 100) / 100 > 1.0) {
          showPrefToast();
          return;
        }
      }
      // 디딤돌 전용 상한 체크 (surcharge 요소 존재 여부로 판별)
      const isDidimdol = !!document.getElementById('surcharge-' + uid);
      if (isDidimdol) {
        const isCurrentlySelected = card.classList.contains('selected-' + colorCls);
        if (!isCurrentlySelected) {
          // 선택 추가 시도 — 상한 초과 여부 미리 계산
          const exclList = document.getElementById('pref-excl-' + uid);
          let prefCap = 0.5;
          if (exclList) {
            const selExcl = exclList.querySelector('.rate-pref-card.selected-blue,.rate-pref-card.selected-green,.rate-pref-card.selected-nb');
            if (selExcl && parseFloat(selExcl.dataset.pref || 0) >= 0.7) prefCap = 0.7;
          }

          // 현재 중복가능 카드 합산
          let prefTotal = 0;
          const prefList = document.getElementById('pref-' + uid);
          if (prefList) {
            prefList.querySelectorAll('.rate-pref-card.selected-blue,.rate-pref-card.selected-green,.rate-pref-card.selected-nb').forEach(function(c) {
              prefTotal += parseFloat(c.dataset.pref || 0);
            });
            const selectEl = prefList.querySelector('[data-pref-select]');
            if (selectEl) prefTotal += parseFloat(selectEl.value || 0);
          }
          // exclList 합산
          if (exclList) {
            const selExcl = exclList.querySelector('.rate-pref-card.selected-blue,.rate-pref-card.selected-green,.rate-pref-card.selected-nb');
            if (selExcl) prefTotal += parseFloat(selExcl.dataset.pref || 0);
          }

          const addVal = parseFloat(card.dataset.pref || 0);
          if (Math.round((prefTotal + addVal) * 100) / 100 > prefCap) {
            showPrefToast();
            return; // 선택 차단
          }
        }
      }
      card.classList.toggle('selected-' + colorCls);
    }
    recalcRate(uid);
  }

  // ── 디딤돌 가산금리 선택 HTML ──
  function surchargeHtml(uid) {
    const checkSvg = icon('check', 10);
    const opts = [
      { val: '0',   label: '해당 없음 (변동금리)' },
      { val: '0.1', label: '5년 단위 변동금리' },
      { val: '0.2', label: '고정금리 10년 적용 (10년 초과 대출)' },
      { val: '0.3', label: '순수 고정금리 / 10년 고정 후 변동 + 대출기간 10년' },
    ];
    const cards = opts.map((o, i) =>
      '<div class="rate-surcharge-card' + (i === 0 ? ' selected-blue' : '') + '" '
      + 'data-surcharge="' + o.val + '" '
      + 'onclick="selectSurcharge(this,\'' + uid + '\')">'
      + '<div class="rate-surcharge-card-check">' + checkSvg + '</div>'
      + '<span class="rate-surcharge-card-label">' + o.label + '</span>'
      + '<span class="rate-surcharge-card-val">' + (o.val === '0' ? '—' : '+' + o.val + '%p') + '</span>'
      + '</div>'
    ).join('');
    return '<div class="rate-surcharge-wrap" id="surcharge-' + uid + '">'
      + '<div class="rate-pref-group-label">금리 방식 (가산금리)</div>'
      + '<div class="rate-surcharge-opts">' + cards + '</div>'
      + '</div>';
  }

  function prefDropdownHtml(uid, content) {
    return '<div class="rate-pref-dropdown" id="pref-dropdown-' + uid + '">'
      + '<button class="rate-pref-dropdown-trigger" type="button" aria-expanded="false" onclick="toggleRatePrefMenu(\'' + uid + '\', event)">'
      + '<span>우대금리</span>'
      + '<span class="rate-pref-dropdown-summary"><span id="pref-dropdown-summary-' + uid + '">선택 없음</span>' + icon('chevronDown', 16) + '</span>'
      + '</button>'
      + '<div class="rate-pref-dropdown-content">' + content + '</div>'
      + '</div>';
  }

  function toggleRatePrefMenu(uid, event) {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    closeRateYearMenus();
    const box = document.getElementById('pref-dropdown-' + uid);
    if (!box) return;
    const willOpen = !box.classList.contains('open');
    document.querySelectorAll('.rate-pref-dropdown.open').forEach(item => item.classList.remove('open'));
    box.classList.toggle('open', willOpen);
    box.querySelector('.rate-pref-dropdown-trigger')?.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
  }

  function selectSurcharge(card, uid) {
    const wrap = document.getElementById('surcharge-' + uid);
    if (!wrap) return;
    wrap.querySelectorAll('.rate-surcharge-card').forEach(c =>
      c.classList.remove('selected-blue')
    );
    card.classList.add('selected-blue');
    recalcRate(uid);
  }

  // ── 계산기 HTML 생성 ──
  function rateCalcHtml(uid, product, income, principal, household, house, region, colorCls) {
    const isBogeumjari = product === 'bogeumjari';
    const isDidimdol   = product === 'didimdol';
    const isNewborn    = product === 'newborn';
    const accentColor  = colorCls === 'green' ? 'var(--green)' : colorCls === 'nb' ? '#ff6b9d' : 'var(--accent)';
    const activeClass  = `active-${colorCls}`;

    // 기한 옵션
    const yearOpts = isBogeumjari
      ? [10,15,20,30,40,50]
      : [10,15,20,30];
    const defaultYear = isBogeumjari ? 30 : 30;
    const yearOptsHtml = yearOpts.map(y =>
      `<button class="rate-dropdown-option${y===defaultYear?' selected':''}" type="button" onclick="selectRateYear('${uid}','${product}',${income},'${household}',${y}, event)">${y}년</button>`
    ).join('');

    // 기본금리 계산
    let baseRate;
    if (isBogeumjari) {
      baseRate = getBogeumBaseRate(defaultYear);
    } else if (isDidimdol) {
      baseRate = getDidimdolBaseRate(income, household, defaultYear);
    } else {
      baseRate = getNewbornRate(income, defaultYear).rate;
    }
    baseRate = Math.round(baseRate * 100) / 100;
    const initSurcharge = isBogeumjari ? getBogeumRegulationSurcharge(region) : 0;
    const initFinalRate = Math.round((baseRate + initSurcharge) * 100) / 100;

    const initAmt = calcMonthly(principal, initFinalRate, 'annuity', defaultYear);

    const chevronSvg = icon('chevronDown', 16);

    return `
      <div class="rate-calc-section" data-color="${colorCls}" data-uid="${uid}" data-product="${product}" data-region="${region}">
        <div class="rate-calc-card rate-calc-card--conditions">
          <div class="rate-flow-head">
            <div>
              <div class="rate-flow-title">금리 조건</div>
              <div class="rate-flow-sub">해당하는 우대 조건을 선택해 적용금리를 확인해요.</div>
            </div>
          </div>
          ${prefDropdownHtml(uid, prefListHtml(uid, product, household, house, region))}
          ${isDidimdol ? surchargeHtml(uid) : ''}
          <div class="rate-summary" id="rs-${uid}">
            <div class="rate-summary-row">
              <span class="rs-label">기본금리</span>
              <span class="rs-val" id="rs-base-${uid}">${baseRate.toFixed(2)}%</span>
            </div>
            <div class="rate-summary-row">
              <span class="rs-label">우대금리</span>
              <span class="rs-val" id="rs-pref-${uid}">0.00%p</span>
            </div>
            ${(isDidimdol || isBogeumjari) ? `<div class="rate-summary-row"><span class="rs-label">가산금리</span><span class="rs-val" id="rs-surcharge-${uid}">+${initSurcharge.toFixed(2)}%p</span></div>` : ''}
            <div class="rate-summary-row rs-final">
              <span class="rs-label">최종 적용금리</span>
              <span class="rs-val" id="rs-final-${uid}" style="color:${accentColor}">${initFinalRate.toFixed(2)}%</span>
            </div>
          </div>
        </div>
        <div class="rate-calc-card rate-calc-card--result">
          <div class="rate-flow-head rate-flow-head--result">
            <div>
              <div class="rate-flow-title">계산 결과</div>
              <div class="rate-flow-sub">상환방식과 대출금액을 바꾸며 첫 달 월 납입액을 확인해요.</div>
            </div>
          </div>
          <div class="rate-dropdown-box rate-dropdown-box--result" id="yr-box-${uid}">
            <span class="rate-dropdown-label">대출 기간</span>
            <div class="rate-dropdown-right">
              <span class="rate-dropdown-val" id="yr-val-${uid}">${defaultYear}년</span>
              <span class="rate-dropdown-chevron">${chevronSvg}</span>
            </div>
            <input type="hidden" id="yr-${uid}" value="${defaultYear}">
            <button class="rate-dropdown-toggle" type="button" aria-haspopup="listbox" aria-expanded="false" onclick="toggleRateYearMenu('${uid}', event)"></button>
            <div class="rate-dropdown-menu" role="listbox" aria-label="대출 기간">
              ${yearOptsHtml}
            </div>
          </div>
          ${loanAmountControlHtml(uid, principal, colorCls)}
          <div class="monthly-result-block">
            <div class="monthly-result-row">
              <span class="monthly-result-label">첫 달 납입액</span>
              <span class="monthly-result-amount" id="mc-amt-${uid}" data-principal="${principal}" data-motion-value="0" data-motion-target="${Math.round(initAmt)}" style="color:${accentColor};text-align:right">${formatWon(initAmt)}</span>
            </div>
            <div class="monthly-result-note" id="mc-note-${uid}">적용금리 ${initFinalRate.toFixed(2)}% · ${defaultYear}년 만기 · 원리금균등 · 1회차 기준</div>
          </div>
          <div class="rate-option-label rate-option-label--compact">
            <span>상환 방식</span>
          </div>
          <div class="repay-method-tabs" id="tabs-${uid}">
            <button class="repay-method-tab ${activeClass}" id="tab-annuity-${uid}" type="button" data-repay-method="annuity" data-repay-uid="${uid}" data-repay-product="${product}" data-repay-color="${colorCls}" data-repay-principal="${principal}">원리금균등</button>
            <button class="repay-method-tab" id="tab-equal-principal-${uid}" type="button" data-repay-method="equal-principal" data-repay-uid="${uid}" data-repay-product="${product}" data-repay-color="${colorCls}" data-repay-principal="${principal}">원금균등</button>
            <button class="repay-method-tab" id="tab-increasing-${uid}" type="button" data-repay-method="increasing" data-repay-uid="${uid}" data-repay-product="${product}" data-repay-color="${colorCls}" data-repay-principal="${principal}">체증식</button>
          </div>
          <button class="sch-open-btn" onclick="openScheduleSheet('${uid}','${colorCls}')" style="color:${accentColor}">
            상환 스케줄 보기 →
          </button>
        </div>
      </div>`;
  }

  // ── 월별 상환 스케줄 ──


  function buildScheduleRows(principal, rate, method, years) {
    var rows = [], rem = principal;
    var n = years * 12, r = rate / 12 / 100;
    if (method === 'annuity') {
      var m = (principal * r * Math.pow(1+r,n)) / (Math.pow(1+r,n) - 1);
      for (var i = 1; i <= n; i++) {
        var int = rem * r, pri = m - int;
        rem -= pri;
        rows.push({ i: i, pri: pri, int: int, t: m, rem: Math.max(rem, 0) });
      }
    } else if (method === 'equal-principal') {
      var pf = principal / n;
      for (var i = 1; i <= n; i++) {
        var int = rem * r, t = pf + int;
        rem -= pf;
        rows.push({ i: i, pri: pf, int: int, t: t, rem: Math.max(rem, 0) });
      }
    } else {
      var a = 2 * principal / (n * (n + 1));
      for (var i = 1; i <= n; i++) {
        var pri = a * i, int = rem * r, t = pri + int;
        rem -= pri;
        rows.push({ i: i, pri: pri, int: int, t: t, rem: Math.max(rem, 0) });
      }
    }
    return rows;
  }

  function fmtMan(won) {
    return Math.round(won / 10000).toLocaleString() + '만';
  }
  function fmtEok(won) {
    return (won / 100000000).toFixed(2) + '억';
  }
  // 억 단위 포맷 (총액용): 1억 미만은 만원, 이상은 "N억 N,NNN만원"
  function fmtEokMan(won) {
    var man = Math.round(won / 10000);
    if (man < 10000) return man.toLocaleString() + '만원';
    var eok = Math.floor(man / 10000);
    var rem = man % 10000;
    return rem > 0 ? eok + '억 ' + rem.toLocaleString() + '만원' : eok + '억원';
  }
  var fmtWon = fmtEokMan;

  // uid별 현재 표시 회차 수 관리
  var scheduleShowCount = {};

  function openScheduleSheet(uid, colorCls) {
    var amtEl = document.querySelector('.rate-calc-section[data-uid="' + uid + '"] [id^="mc-amt-"]');
    if (!amtEl) return;
    var principal = parseFloat(amtEl.dataset.principal || 0);
    if (principal <= 0) return;

    var rateEl = document.getElementById('rs-final-' + uid);
    var rate   = parseFloat(rateEl ? rateEl.textContent : 0);
    if (!rate) return;

    var yrEl  = document.getElementById('yr-' + uid);
    var years = parseInt(yrEl ? yrEl.value : 30) || 30;

    var tabs      = document.getElementById('tabs-' + uid);
    var activeTab = tabs ? tabs.querySelector('[class*="active-"]') : null;
    var method    = 'annuity';
    if (activeTab) {
      if (activeTab.id.includes('equal-principal')) method = 'equal-principal';
      else if (activeTab.id.includes('increasing')) method = 'increasing';
    }
    var methodLabel = method === 'equal-principal' ? '원금균등' : method === 'increasing' ? '체증식' : '원리금균등';

    var rows = buildScheduleRows(principal, rate, method, years);
    var totalPay = rows.reduce(function(s, r) { return s + r.t;   }, 0);
    var totalInt = rows.reduce(function(s, r) { return s + r.int; }, 0);

    // 요약
    document.getElementById('schSumPay').textContent = fmtWon(totalPay);
    document.getElementById('schSumInt').textContent = fmtWon(totalInt);
    document.getElementById('schSubLabel').textContent =
      (principal/100000000).toFixed(1) + '억 · ' + rate.toFixed(2) + '% · ' + years + '년 · ' + methodLabel;

    // 테이블
    document.getElementById('schTableBody').innerHTML = rows.map(function(row) {
      return '<tr>' +
        '<td>' + row.i + '회</td>' +
        '<td class="ssp">' + fmtMan(row.pri) + '</td>' +
        '<td class="ssi">' + fmtMan(row.int) + '</td>' +
        '<td class="sst">' + fmtMan(row.t)   + '</td>' +
        '<td style="color:var(--label3)">' + fmtEok(row.rem) + '</td>' +
      '</tr>';
    }).join('');

    // 바텀시트 오픈
    document.getElementById('schOverlay').classList.add('open');
    var sheet = document.getElementById('schSheet');
    sheet.classList.add('open');
    sheet.querySelector('.sch-sheet-body').scrollTop = 0;
  }

  function closeScheduleSheet() {
    document.getElementById('schOverlay').classList.remove('open');
    document.getElementById('schSheet').classList.remove('open');
  }

  function renderSchedule(uid) {
    // 바텀시트 방식으로 전환 후 인라인 테이블 없음 — 유지만
  }

  function toggleSchedule(uid) {
    // 미사용
  }

  // ── 실시간 재계산 ──
  function recalcRate(uid) {
    const el = document.getElementById('rs-base-' + uid);
    if (!el) return;

    const baseRate = parseFloat(el.textContent);
    const years    = (parseInt(document.getElementById('yr-' + uid)?.value || 30) || 30);

    // 카드형 우대금리 합산
    let prefTotal = 0;
    let prefExtraTotal = 0;

    // 중복불가 카드 (excl 그룹)
    const exclList = document.getElementById('pref-excl-' + uid);
    if (exclList) {
      const selCard = exclList.querySelector('.rate-pref-card.selected-blue,.rate-pref-card.selected-green,.rate-pref-card.selected-nb');
      if (selCard) prefTotal += parseFloat(selCard.dataset.pref || 0);
    }

    // 중복가능 카드 + 청약저축 드롭다운
    const prefList = document.getElementById('pref-' + uid);
    if (prefList) {
      prefList.querySelectorAll('.rate-pref-card.selected-blue,.rate-pref-card.selected-green,.rate-pref-card.selected-nb').forEach(card => {
        const cardPref = parseFloat(card.dataset.pref || 0);
        if (card.dataset.prefExtra === 'electronic') prefExtraTotal += cardPref;
        else prefTotal += cardPref;
      });
      const selectEl = prefList.querySelector('[data-pref-select]');
      if (selectEl) prefTotal += parseFloat(selectEl.value || 0);
    }

    // 상품별 우대금리 상한 적용
    const noteEl = document.getElementById('mc-note-' + uid);
    const calcSectionForProduct = document.getElementById('tabs-' + uid)?.closest('[data-color]');
    const isBogeumjari = calcSectionForProduct?.dataset.color === 'green'
      || noteEl?.textContent?.includes('보금자리')
      || document.getElementById('tab-annuity-' + uid)?.classList.contains('active-green');

    // 기한에 따른 기본금리 갱신 — DOM에서 읽기
    const baseEl   = document.getElementById('rs-base-' + uid);
    const curBase  = parseFloat(baseEl?.textContent) || 3.0;

    prefTotal = Math.round(prefTotal * 100) / 100;
    prefExtraTotal = Math.round(prefExtraTotal * 100) / 100;

    if (isBogeumjari) {
      prefTotal = Math.min(prefTotal, 1.0);
      prefTotal = Math.round((prefTotal + prefExtraTotal) * 100) / 100;
    }

    // 디딤돌 우대금리 상한 적용 (일반 0.5%p, 다자녀 0.7%p)
    if (document.getElementById('surcharge-' + uid)) {
      const exclListForCap = document.getElementById('pref-excl-' + uid);
      let prefCap = 0.5;
      if (exclListForCap) {
        const selExcl = exclListForCap.querySelector('.rate-pref-card.selected-blue,.rate-pref-card.selected-green,.rate-pref-card.selected-nb');
        if (selExcl && parseFloat(selExcl.dataset.pref || 0) >= 0.7) prefCap = 0.7;
      }
      prefTotal = Math.min(prefTotal, prefCap);
      prefTotal = Math.round(prefTotal * 100) / 100;
    }

    // 가산금리
    const surchargeWrap = document.getElementById('surcharge-' + uid);
    let surcharge = 0;
    if (surchargeWrap) {
      const selSurcharge = surchargeWrap.querySelector('.rate-surcharge-card.selected-blue');
      if (selSurcharge) surcharge = parseFloat(selSurcharge.dataset.surcharge || 0);
    }
    if (isBogeumjari) {
      const sectionRegion = calcSectionForProduct?.dataset.region || '';
      surcharge += getBogeumRegulationSurcharge(sectionRegion);
    }
    surcharge = Math.round(surcharge * 100) / 100;

    // 최종금리 계산: 기본금리 - 우대금리 + 가산금리, 최저 1.2%
    let finalRate = Math.max(curBase - prefTotal + surcharge, 1.2);
    finalRate = Math.round(finalRate * 100) / 100;

    // 요약 갱신
    document.getElementById('rs-pref-' + uid).textContent = '-' + prefTotal.toFixed(2) + '%p';
    const prefDropdownSummary = document.getElementById('pref-dropdown-summary-' + uid);
    if (prefDropdownSummary) prefDropdownSummary.textContent = prefTotal > 0 ? '-' + prefTotal.toFixed(2) + '%p 적용' : '선택 없음';
    const surchargeEl = document.getElementById('rs-surcharge-' + uid);
    if (surchargeEl) surchargeEl.textContent = '+' + surcharge.toFixed(2) + '%p';
    document.getElementById('rs-final-' + uid).textContent = finalRate.toFixed(2) + '%';

    // 현재 선택된 상환방식 찾기
    const tabs = document.getElementById('tabs-' + uid);
    let method = 'annuity';
    if (tabs) {
      const activeTab = tabs.querySelector('.repay-method-tab.active-blue, .repay-method-tab.active-green, .repay-method-tab.active-nb');
      if (activeTab) {
        if (activeTab.id.includes('equal-principal')) method = 'equal-principal';
        else if (activeTab.id.includes('increasing'))    method = 'increasing';
      }
    }

    // 체증식 50년 불가 처리 (보금자리론)
    const incBtn = document.getElementById('tab-increasing-' + uid);
    if (incBtn) {
      const isInc50 = years === 50;
      incBtn.disabled = isInc50;
      if (isInc50 && method === 'increasing') {
        method = 'annuity';
        const tabs = document.getElementById('tabs-' + uid);
        if (tabs) {
          tabs.querySelectorAll('.repay-method-tab').forEach(b =>
            b.classList.remove('active-blue','active-green','active-nb')
          );
          const annuityBtn = document.getElementById('tab-annuity-' + uid);
          if (annuityBtn) {
            // data-color 속성에서 colorCls 읽기
            const section = annuityBtn.closest('[data-color]');
            const colorCls = section ? section.dataset.color : 'blue';
            annuityBtn.classList.add('active-' + colorCls);
          }
        }
      }
    }

    // 월납입 재계산
    const amtEl = document.getElementById('mc-amt-' + uid);
    if (amtEl) {
      let principal = parseFloat(amtEl.dataset.principal || 0);
      const dynamicNewborn = syncNewbornDynamicLimit(uid, finalRate, years, method);
      const dynamicDidimdol = syncDidimdolDynamicLimit(uid, finalRate, years, method);
      const dynamicBogeum = syncBogeumDynamicLimit(uid, finalRate, years, method);
      if (dynamicNewborn) principal = dynamicNewborn.selectedPrincipal ?? Math.max(0, dynamicNewborn.displayLimit) * 100000000;
      else if (dynamicDidimdol) principal = dynamicDidimdol.selectedPrincipal ?? Math.max(0, dynamicDidimdol.displayLimit) * 100000000;
      else if (dynamicBogeum) principal = dynamicBogeum.selectedPrincipal ?? Math.max(0, dynamicBogeum.finalLimit) * 100000000;
      if (principal > 0) {
        const amt = calcMonthly(principal, finalRate, method, years);
        amtEl.dataset.motionTarget = String(Math.round(amt));
        setAnimatedAmount(amtEl, amt, formatWon);
      }
    }
    if (noteEl) {
      const methodLabel = method === 'equal-principal' ? '원금균등' : method === 'increasing' ? '체증식' : '원리금균등';
      noteEl.textContent = `적용금리 ${finalRate.toFixed(2)}% · ${years}년 만기 · ${methodLabel} · 1회차 기준`;
    }

    // 상환 스케줄 갱신 (초기화 후 렌더)
    scheduleShowCount[uid] = 12;
    renderSchedule(uid);
    updateResultFloatingSummary();
  }

  // 기한 변경 시 기본금리도 갱신 (디딤돌/신생아 기한별 금리 반영)
  function recalcRateWithYear(uid, product, income, household) {
    const years   = (parseInt(document.getElementById('yr-' + uid)?.value || 30) || 30);
    const baseEl  = document.getElementById('rs-base-' + uid);
    if (!baseEl) return;

    let newBase;
    if (product === 'bogeumjari') {
      newBase = getBogeumBaseRate(years);
    } else if (product === 'didimdol') {
      newBase = getDidimdolBaseRate(income, household, years);
    } else {
      // 신생아: 기한별 금리 적용
      newBase = getNewbornRate(income, years).rate;
    }
    newBase = Math.round(newBase * 100) / 100;
    baseEl.textContent = newBase.toFixed(2) + '%';
    recalcRate(uid);
  }

  function closeRateYearMenus(exceptUid) {
    document.querySelectorAll('.rate-dropdown-box.open').forEach(box => {
      if (exceptUid && box.id === 'yr-box-' + exceptUid) return;
      box.classList.remove('open');
      box.querySelector('.rate-dropdown-toggle')?.setAttribute('aria-expanded', 'false');
    });
  }

  function toggleRateYearMenu(uid, event) {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    const box = document.getElementById('yr-box-' + uid);
    if (!box) return;
    const willOpen = !box.classList.contains('open');
    closeRateYearMenus(uid);
    box.classList.toggle('open', willOpen);
    box.querySelector('.rate-dropdown-toggle')?.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
  }

  function selectRateYear(uid, product, income, household, year, event) {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    const valueEl = document.getElementById('yr-' + uid);
    const labelEl = document.getElementById('yr-val-' + uid);
    const box = document.getElementById('yr-box-' + uid);
    if (valueEl) valueEl.value = String(year);
    if (labelEl) labelEl.textContent = year + '년';
    if (box) {
      box.querySelectorAll('.rate-dropdown-option').forEach(btn => {
        btn.classList.toggle('selected', btn.textContent.trim() === year + '년');
      });
    }
    closeRateYearMenus();
    recalcRateWithYear(uid, product, income, household);
  }

  // 상환방식 탭 전환
  function selectRepayTab(uid, method, product, colorCls, principal) {
    const years    = (parseInt(document.getElementById('yr-' + uid)?.value || 30) || 30);
    if (method === 'increasing' && years === 50) return; // 체증식 50년 불가
    const finalRate = parseFloat(document.getElementById('rs-final-' + uid)?.textContent || 3.0);
    const tabs = document.getElementById('tabs-' + uid);
    if (tabs) {
      tabs.querySelectorAll('.repay-method-tab').forEach(b => {
        b.classList.remove('active-blue','active-green','active-nb');
      });
      document.getElementById(`tab-${method}-${uid}`)?.classList.add(`active-${colorCls}`);
    }
    const amtEl = document.getElementById('mc-amt-' + uid);
    let currentPrincipal = amtEl ? parseFloat(amtEl.dataset.principal || principal || 0) : principal;
    const dynamicNewborn = syncNewbornDynamicLimit(uid, finalRate, years, method);
    const dynamicDidimdol = syncDidimdolDynamicLimit(uid, finalRate, years, method);
    const dynamicBogeum = syncBogeumDynamicLimit(uid, finalRate, years, method);
    if (dynamicNewborn) currentPrincipal = dynamicNewborn.selectedPrincipal ?? Math.max(0, dynamicNewborn.displayLimit) * 100000000;
    else if (dynamicDidimdol) currentPrincipal = dynamicDidimdol.selectedPrincipal ?? Math.max(0, dynamicDidimdol.displayLimit) * 100000000;
    else if (dynamicBogeum) currentPrincipal = dynamicBogeum.selectedPrincipal ?? Math.max(0, dynamicBogeum.finalLimit) * 100000000;
    if (amtEl) {
      amtEl.dataset.principal = String(currentPrincipal);
    }
    // This is the sole monthly-payment update path after a repayment-method change.
    refreshSelectedLoanMonthly(uid);
    const noteEl = document.getElementById('mc-note-' + uid);
    if (noteEl) {
      const methodLabel = method === 'equal-principal' ? '원금균등' : method === 'increasing' ? '체증식' : '원리금균등';
      noteEl.textContent = `적용금리 ${finalRate.toFixed(2)}% · ${years}년 만기 · ${methodLabel} · 1회차 기준`;
    }

    // 상환 스케줄 갱신 (초기화 후 렌더)
    scheduleShowCount[uid] = 12;
    renderSchedule(uid);
    updateResultFloatingSummary();
  }

  document.addEventListener('click', function(event) {
    const button = event.target.closest('.repay-method-tab[data-repay-method]');
    if (!button) return;
    event.preventDefault();
    selectRepayTab(
      button.dataset.repayUid,
      button.dataset.repayMethod,
      button.dataset.repayProduct,
      button.dataset.repayColor,
      Number(button.dataset.repayPrincipal || 0)
    );
  });
  window.selectRepayTab = selectRepayTab;

  const ROOM_DEDUCTION_LABELS = {
    seoul: '서울',
    metro: '수도권·세종·용인·화성·김포',
    city: '광역시·안산·광주 등',
    other: '기타 지역'
  };

  function formatRoomDeductionAmount(eok) {
    if (eok < 1) return Math.round(eok * 10000).toLocaleString() + '만원';
    return formatLimit(eok);
  }

  function getDefaultRoomRegionKey(region) {
    if (region === '규제지역') return 'seoul';
    if (region === '수도권') return 'metro';
    return 'other';
  }

  function isRoomDeductionMetroScope(regionKey) {
    return regionKey === 'seoul' || regionKey === 'metro';
  }

  function getRoomDeductionState(product, baseLimit, income, price, house, region, regionKey, desiredOn, household) {
    const key = regionKey || getDefaultRoomRegionKey(region);
    const rawDeduction = Math.min(ROOM_DEDUCTION_AMOUNTS[key] || 0, price * 0.5);
    const group = household || '';
    let checked = true;
    let locked = true;
    let toggleVisible = false;
    let note = '';

    if (product === 'didimdol') {
      const specialHousehold = group === '신혼' || group === '2자녀이상';
      const canWaive = price <= 3 || (house === '생애최초' && price <= (specialHousehold ? 6 : 5));
      toggleVisible = canWaive;
      locked = !canWaive;
      checked = canWaive ? !!desiredOn : true;
      note = canWaive
        ? (checked
            ? '방공제를 적용한 예상 한도예요. 보증 가능 조건을 가정해 제외했을 때의 차이는 토글로 확인할 수 있어요.'
            : '보증 가능 조건을 가정해 방공제를 제외한 예상 한도예요. 실제 실행 가능 여부는 보증 심사와 조건에 따라 달라질 수 있어요.')
        : '현재 조건에서는 방공제가 기본 적용되는 것으로 계산했어요. 디딤돌은 가격·생애최초·가구유형에 따라 일부 보증 가능 구간에서만 제외 가능성을 반영합니다.';
    } else if (product === 'newborn') {
      const canWaive = house === '생애최초' && price <= 6;
      toggleVisible = canWaive;
      locked = !canWaive;
      checked = canWaive ? !!desiredOn : true;
      note = canWaive
        ? (checked
            ? '실거주 목적 기준으로 단순화해 방공제를 적용한 예상 한도예요. 생애최초·6억 이하 조건에서는 제외했을 때의 차이를 토글로 확인할 수 있어요.'
            : '실거주 목적 기준으로 단순화해 방공제를 제외한 예상 한도예요. 실제 보증 가능 여부와 실행 조건에 따라 달라질 수 있어요.')
        : '현재 조건에서는 방공제를 적용한 예상 한도로 계산했어요. 신생아 특례는 생애최초이면서 주택가격 6억원 이하인 경우에만 방공제 제외 가능성을 반영합니다.';
    }

    const deduction = checked ? rawDeduction : 0;
    return {
      key,
      checked,
      locked,
      toggleVisible,
      rawDeduction,
      deduction,
      finalLimit: Math.max(0, baseLimit - deduction),
      note
    };
  }

  function roomDeductionHtml(uid, product, state, baseLimit, price, income, house, region, household) {
    if (product !== 'didimdol' && product !== 'newborn') return '';
    const colorCls = product === 'newborn' ? 'nb' : 'blue';
    const opts = Object.keys(ROOM_DEDUCTION_LABELS).map(function(key) {
      return '<option value="' + key + '"' + (state.key === key ? ' selected' : '') + '>'
        + ROOM_DEDUCTION_LABELS[key] + ' · ' + formatRoomDeductionAmount(ROOM_DEDUCTION_AMOUNTS[key]) + '</option>';
    }).join('');
    const toggleHtml = state.toggleVisible
      ? '<label class="room-toggle ' + colorCls + '"><input id="room-toggle-' + uid + '" type="checkbox" onchange="updateRoomDeduction(\'' + uid + '\')" '
        + (state.checked ? 'checked ' : '') + '><span class="room-toggle-track"></span></label>'
      : '';
    return '<div class="room-deduction-box" id="room-box-' + uid + '" data-room-card="true" data-product="' + product
      + '" data-base-limit="' + baseLimit + '" data-price="' + price + '" data-income="' + income
      + '" data-house="' + house + '" data-region="' + region + '" data-household="' + household + '" data-room-desired-on="' + (state.checked ? '1' : '0') + '" data-room-region-key="' + state.key + '">'
      + '<div class="room-deduction-head">'
      + '<div><div class="room-deduction-title">방공제 반영</div><div class="room-deduction-sub">임대차 없음 · 아파트 1개 방 기준</div></div>'
      + toggleHtml
      + '</div>'
      + '<select class="room-deduction-select" id="room-region-' + uid + '" onchange="updateRoomDeduction(\'' + uid + '\')">' + opts + '</select>'
      + '<div class="room-deduction-row"><span>방공제 차감 전</span><span id="room-base-' + uid + '">' + formatLimit(baseLimit) + '</span></div>'
      + '<div class="room-deduction-row"><span>방공제 금액</span><span id="room-deduct-' + uid + '">'
      + (state.deduction > 0 ? '-' + formatRoomDeductionAmount(state.deduction) : '미적용') + '</span></div>'
      + '<div class="room-deduction-row final ' + colorCls + '"><span>차감 후 예상 한도</span><span id="room-final-' + uid + '">' + formatLimit(state.finalLimit) + '</span></div>'
      + '<div class="room-deduction-note" id="room-note-' + uid + '">' + state.note + '</div>'
      + '</div>';
  }

  function applyRoomLimitToRate(uid, finalLimit) {
    const amtEl = document.getElementById('mc-amt-' + uid);
    if (!amtEl) return;
    const selectedPrincipal = syncLoanAmountControl(uid, finalLimit * 100000000, { preserve: false });
    amtEl.dataset.principal = String(selectedPrincipal);
    recalcRate(uid);
    refreshSelectedLoanMonthly(uid);
    requestAnimationFrame(updateResultFloatingSummary);
  }

  function updateRoomDeduction(uid) {
    const box = document.getElementById('room-box-' + uid);
    if (!box) return;
    const toggle = document.getElementById('room-toggle-' + uid);
    const regionEl = document.getElementById('room-region-' + uid);
    const state = getRoomDeductionState(
      box.dataset.product,
      parseFloat(box.dataset.baseLimit || 0),
      parseFloat(box.dataset.income || 0),
      parseFloat(box.dataset.price || 0),
      box.dataset.house,
      box.dataset.region,
      regionEl ? regionEl.value : null,
      toggle ? toggle.checked : false,
      box.dataset.household || ''
    );

    if (toggle) {
      toggle.checked = state.checked;
    }
    box.dataset.roomDesiredOn = state.checked ? '1' : '0';
    box.dataset.roomRegionKey = state.key;

    const deductEl = document.getElementById('room-deduct-' + uid);
    const finalEl = document.getElementById('room-final-' + uid);
    const noteEl = document.getElementById('room-note-' + uid);
    if (deductEl) deductEl.textContent = state.deduction > 0 ? '-' + formatRoomDeductionAmount(state.deduction) : '미적용';
    if (finalEl) finalEl.textContent = formatLimit(state.finalLimit);
    if (noteEl) noteEl.textContent = state.note;

    const card = box.closest('.limit-detail-card');
    const amountEl = card ? card.querySelector('[data-room-final-amount]') : null;
    if (amountEl) {
      const nextLimitWon = Math.round(state.finalLimit * 100000000);
      amountEl.dataset.motionTarget = String(nextLimitWon);
      setAnimatedAmount(amountEl, nextLimitWon, formatLimitWon);
    }
    animateLoanBar(uid, state.finalLimit, parseFloat(box.dataset.price || 0));
    document.querySelectorAll('.room-sync-' + box.dataset.product).forEach(function(el) {
      el.textContent = formatLimit(state.finalLimit);
    });

    applyRoomLimitToRate(uid, state.finalLimit);
  }

  function limitCardHtml(colorCls, ltvLimit, maxLimit, finalLimit, price, household, house, children, region, income, dtiLimit, otherLoanInterest) {
    const safeDtiLimit = typeof dtiLimit === 'number' ? dtiLimit : Infinity;
    const appliedValue = Math.min(ltvLimit, maxLimit, safeDtiLimit);
    const ltvApplied    = appliedValue === ltvLimit;
    const appliedCls    = ltvApplied ? ` applied${colorCls === 'green' ? ' green' : ''}` : '';
    const maxAppliedCls = appliedValue === maxLimit ? ` applied${colorCls === 'green' ? ' green' : ''}` : '';
    const dtiAppliedCls = appliedValue === safeDtiLimit ? ` applied${colorCls === 'green' ? ' green' : ''}` : '';
    const houseLabel    = household === '신혼' || children === '2명이상' ? '신혼·다자녀'
                        : house === '생애최초' ? '생애최초' : '일반';
    const dtiLimitPct = colorCls === 'green' ? getBogeumDtiLimit(region, house, income, price) : 60;
    let reasonText = ltvApplied
      ? `LTV ${Math.round(ltvLimit/price*100)}% 기준 적용 · 주택가격 <em>${price}억 × ${Math.round(ltvLimit/price*100)}%</em> = <em>${formatLimit(ltvLimit)}</em>`
      : `상품 한도 기준 적용 · <em>${houseLabel}</em> 가구 최대 한도 <em>${formatLimit(maxLimit)}</em>`;
    if ((colorCls === 'green' || colorCls === 'blue') && Number.isFinite(safeDtiLimit) && appliedValue === safeDtiLimit) {
      reasonText = `DTI ${dtiLimitPct}% 기준 적용 · 소득/기타부채 기준 최대 <em>${formatLimit(safeDtiLimit)}</em>`;
    }

    const uid          = colorCls + '_' + Math.random().toString(36).slice(2, 7);
    const product      = colorCls === 'blue' ? 'didimdol' : 'bogeumjari';
    const roomState    = product === 'didimdol'
      ? getRoomDeductionState(product, finalLimit, income, price, house, region, null, true, household)
      : null;
    const displayLimit = roomState ? roomState.finalLimit : finalLimit;
    const principalWon = displayLimit * 100000000;

    return `
        <div class="loan-result-flow loan-result-flow--${colorCls}">
        <div class="limit-detail-card ${colorCls}-top"${(colorCls === 'green' || colorCls === 'blue') ? ` data-limit-product="${product}" data-limit-ltv-limit="${ltvLimit}" data-limit-max-limit="${maxLimit}" data-limit-price="${price}" data-limit-income="${income}" data-limit-region="${region}" data-limit-house="${house}" data-limit-household="${household}" data-limit-other-loan="${otherLoanInterest || 0}"` : ''}${colorCls === 'green' ? ` data-bogeum-limit-card data-bogeum-ltv-limit="${ltvLimit}" data-bogeum-max-limit="${maxLimit}" data-bogeum-price="${price}" data-bogeum-income="${income}" data-bogeum-region="${region}" data-bogeum-house="${house}" data-bogeum-household="${household}" data-bogeum-other-loan="${otherLoanInterest || 0}"` : ''}${colorCls === 'blue' ? ` data-didimdol-limit-card data-didimdol-ltv-limit="${ltvLimit}" data-didimdol-max-limit="${maxLimit}" data-didimdol-price="${price}" data-didimdol-income="${income}" data-didimdol-region="${region}" data-didimdol-house="${house}" data-didimdol-household="${household}" data-didimdol-other-loan="${otherLoanInterest || 0}"` : ''}>
          <div class="limit-detail-label">예상 대출 한도</div>
          <div class="limit-detail-amount ${colorCls}" data-room-final-amount ${(colorCls === 'green' || colorCls === 'blue') ? 'data-limit-amount' : ''} ${colorCls === 'green' ? 'data-bogeum-limit-amount' : ''} ${colorCls === 'blue' ? 'data-didimdol-limit-amount' : ''} data-motion-value="0" data-motion-target="${Math.round(displayLimit * 100000000)}">${formatLimit(displayLimit)}</div>
          <div class="limit-breakdown">
            <div class="limit-breakdown-item">
              <span class="breakdown-label">LTV ${Math.round(ltvLimit/price*100)}% 적용</span>
              <span class="breakdown-val${appliedCls}" ${(colorCls === 'green' || colorCls === 'blue') ? 'data-limit-ltv' : ''} ${colorCls === 'green' ? 'data-bogeum-limit-ltv' : ''} ${colorCls === 'blue' ? 'data-didimdol-limit-ltv' : ''}>${formatLimit(ltvLimit)}</span>
            </div>
            <div class="limit-breakdown-item">
              <span class="breakdown-label">상품 최대 한도</span>
              <span class="breakdown-val${maxAppliedCls}" ${(colorCls === 'green' || colorCls === 'blue') ? 'data-limit-max' : ''} ${colorCls === 'green' ? 'data-bogeum-limit-max' : ''} ${colorCls === 'blue' ? 'data-didimdol-limit-max' : ''}>${formatLimit(maxLimit)}</span>
            </div>
            ${(colorCls === 'green' || colorCls === 'blue') ? `<div class="limit-breakdown-item limit-breakdown-item--info">
              <div class="limit-breakdown-topline">
                <span class="breakdown-label">DTI 기준 한도</span>
                <button class="limit-info-trigger" type="button" aria-expanded="false" onclick="openDtiInfoSheet(this)">
                  ${icon('info', 12)}
                </button>
              </div>
              <span class="breakdown-val${dtiAppliedCls}" ${(colorCls === 'green' || colorCls === 'blue') ? 'data-limit-dti' : ''} ${colorCls === 'green' ? 'data-bogeum-limit-dti' : ''} ${colorCls === 'blue' ? 'data-didimdol-limit-dti' : ''}>${formatDtiLimitText(safeDtiLimit, ltvLimit, maxLimit)}</span>
            </div>` : ''}
          </div>
          <div class="limit-applied-note" ${(colorCls === 'green' || colorCls === 'blue') ? 'data-limit-note' : ''} ${colorCls === 'green' ? 'data-bogeum-limit-note' : ''} ${colorCls === 'blue' ? 'data-didimdol-limit-note' : ''}>${reasonText}</div>
          <div class="limit-reason">LTV 계산은 생애최초와 규제지역을 반영해 자동 계산되며, 개인별 신용 및 소득에 따라 달라질 수 있습니다. 보다 자세한 산정내역은 한국주택금융공사에서 꼭 확인이 필요합니다.</div>
          ${roomState ? roomDeductionHtml(uid, product, roomState, finalLimit, price, income, house, region, household) : ''}
          ${colorCls === 'green' && house === '생애최초' && region !== '규제지역' && region !== '수도권' ? `
          <div class="ltv80-notice">
            <div class="ltv80-notice-icon">⚠️</div>
            <div class="ltv80-notice-text"><strong>LTV 80% 적용 안내</strong><br>특례구입자금 보증 가입 및 아파트인 경우 LTV 80%까지 가능합니다. 정확한 적용 기준은 심사를 통해 결정되며, 이 수치는 참고용 예측치입니다.</div>
          </div>` : ''}
          ${loanRatioBarHtml(uid, displayLimit, price, colorCls === 'green' ? 'var(--green)' : 'var(--accent)')}
        </div>
        ${rateCalcHtml(uid, product, income, principalWon, household, house, region, colorCls)}
        </div>`;
  }

  // ── 시중은행 전용 주의사항 ──
  function bankNoticeHtml() {
    const items = [
      '표시 금리는 전월 취급 평균금리 기준이며, 실제 금리는 신용도·소득·담보 심사 후 결정됩니다.',
      '월납입 추정액은 원리금균등상환 방식 참고용 수치로 실제 납입액과 다를 수 있습니다.',
      '혼합금리(일정 기간 고정 후 변동)는 고정금리로 분류됩니다.',
      '규제지역 여부 및 생애최초 여부에 따라 LTV가 달라질 수 있으며, 실제 규제 적용과 다를 수 있습니다.',
      'DSR 시뮬레이션은 무대출 상황 기준의 참고용 결과입니다. 최종 대출 가능 여부 및 한도는 금융사 심사로 결정되며, 기존 대출이 있을 경우 실제 한도는 더 낮거나 심사가 불가할 수 있습니다.',
      'DSR 시뮬레이션은 모든 대출이 없는 무대출 상황을 가정합니다. 기존 주담대·신용대출·2금융권 대출이 있다면 실제 대출 가능 금액은 더 적거나 심사가 불가할 수 있으며, 반드시 수탁 은행 상담이 필요합니다.',
      'DSR 스트레스 금리는 수도권·규제지역 3.0%, 지방 0.75%를 적용했어요. 고정금리는 혼합형·주기형 유형에 따라 스트레스 금리가 일부만 반영되며(여기서는 약 60%로 추정), 실제 금융사 심사 조건과 다를 수 있습니다. 참고용으로만 사용해 주세요.',
    ];
    return `
      <div class="group-label">꼭 확인해 주세요</div>
      <div class="notice-list">
        ${items.map(t => `<div class="notice-item">${t}</div>`).join('')}
      </div>`;
  }

  // ── 공통: 주의사항 bullet ──
  function noticeHtml() {
    return `
        <div class="group-label">주의사항</div>
        <div class="notice-list">
          <div class="notice-item">자세한 조건은 <strong>주택금융공사 업무처리기준</strong> 확인 필수</div>
        </div>`;
  }

  // ── LOGIC ──
  function newbornLimitCardHtml(ltvLimit, maxLimit, finalLimit, price, house, rate30, income, household, region, dtiLimit, otherLoanInterest) {
    const ltvPct   = Math.round(ltvLimit / price * 100);
    const ltvLabel = ltvPct + '%';
    const safeDtiLimit = typeof dtiLimit === 'number' ? dtiLimit : Infinity;
    const appliedValue = Math.min(ltvLimit, maxLimit, safeDtiLimit);
    const ltvApplied = appliedValue === ltvLimit;
    const appliedCls = ltvApplied ? ' applied nb' : '';
    const maxAppliedCls = appliedValue === maxLimit ? ' applied nb' : '';
    const dtiAppliedCls = appliedValue === safeDtiLimit ? ' applied nb' : '';
    let reasonText = ltvApplied
      ? 'LTV ' + ltvLabel + ' 기준 · 주택가격 <em>' + price + '억 × ' + ltvLabel + '</em> = <em>' + formatLimit(ltvLimit) + '</em>'
      : '상품 한도 기준 · 최대 <em>' + formatLimit(maxLimit) + '</em>';
    if (Number.isFinite(safeDtiLimit) && appliedValue === safeDtiLimit) {
      reasonText = 'DTI 60% 기준 적용 · 소득/기타부채 기준 최대 <em>' + formatLimit(safeDtiLimit) + '</em>';
    }

    const uid = 'nb_' + Math.random().toString(36).slice(2, 7);
    const roomState = getRoomDeductionState('newborn', finalLimit, income, price, house, region, null, true, household);
    const displayLimit = roomState.finalLimit;
    const principalWon = displayLimit * 100000000;

    return '<div class="loan-result-flow loan-result-flow--nb">'
      + '<div class="limit-detail-card" style="border-top:3px solid #ff6b9d" data-limit-product="newborn" data-limit-ltv-limit="' + ltvLimit + '" data-limit-max-limit="' + maxLimit + '" data-limit-price="' + price + '" data-limit-income="' + income + '" data-limit-region="' + region + '" data-limit-house="' + house + '" data-limit-household="' + household + '" data-limit-other-loan="' + (otherLoanInterest || 0) + '" data-newborn-limit-card data-newborn-ltv-limit="' + ltvLimit + '" data-newborn-max-limit="' + maxLimit + '" data-newborn-price="' + price + '" data-newborn-income="' + income + '" data-newborn-region="' + region + '" data-newborn-house="' + house + '" data-newborn-household="' + household + '" data-newborn-other-loan="' + (otherLoanInterest || 0) + '">'
      + '<div class="limit-detail-label">예상 대출 한도</div>'
      + '<div class="limit-detail-amount" style="color:#ff6b9d" data-room-final-amount data-limit-amount data-newborn-limit-amount data-motion-value="0" data-motion-target="' + Math.round(displayLimit * 100000000) + '">' + formatLimit(displayLimit) + '</div>'
      + '<div class="limit-breakdown">'
      + '<div class="limit-breakdown-item">'
      + '<span class="breakdown-label">LTV ' + ltvLabel + ' 적용</span>'
      + '<span class="breakdown-val' + appliedCls + '" data-limit-ltv data-newborn-limit-ltv>' + formatLimit(ltvLimit) + '</span>'
      + '</div>'
      + '<div class="limit-breakdown-item">'
      + '<span class="breakdown-label">상품 최대 한도</span>'
      + '<span class="breakdown-val' + maxAppliedCls + '" data-limit-max data-newborn-limit-max>' + formatLimit(maxLimit) + '</span>'
      + '</div>'
      + '<div class="limit-breakdown-item limit-breakdown-item--info">'
      + '<div class="limit-breakdown-topline">'
      + '<span class="breakdown-label">DTI 기준 한도</span>'
      + '<button class="limit-info-trigger" type="button" aria-expanded="false" onclick="openDtiInfoSheet(this)">'
      + icon('info', 12)
      + '</button>'
      + '</div>'
      + '<span class="breakdown-val' + dtiAppliedCls + '" data-limit-dti data-newborn-limit-dti>' + formatDtiLimitText(safeDtiLimit, ltvLimit, maxLimit) + '</span>'
      + '</div>'
      + '</div>'
      + '<div class="limit-applied-note" data-limit-note data-newborn-limit-note>' + reasonText + '</div>'
      + '<div class="limit-reason">LTV 계산은 생애최초와 규제지역을 반영해 자동 계산되며, 개인별 신용 및 소득에 따라 달라질 수 있습니다. 보다 자세한 산정내역은 기금e든든에서 꼭 확인이 필요합니다.</div>'
      + roomDeductionHtml(uid, 'newborn', roomState, finalLimit, price, income, house, region, household)
      + loanRatioBarHtml(uid, displayLimit, price, '#ff6b9d')
      + '</div>'
      + rateCalcHtml(uid, 'newborn', income, principalWon, household, house, region, 'nb')
      + '</div>';
  }

  function newbornRateTableHtml(income) {
    let tbody = '';
    NEWBORN_RATE_TABLE.forEach(function(r) {
      const mine = income <= r.maxIncome && (NEWBORN_RATE_TABLE.indexOf(r) === 0 || income > NEWBORN_RATE_TABLE[NEWBORN_RATE_TABLE.indexOf(r)-1].maxIncome);
      const bg = mine ? 'background:rgba(255,107,157,0.15)' : '';
      const fw = mine ? 'font-weight:700;color:#ff6b9d' : 'color:var(--label2)';
      tbody += '<tr style="' + bg + '">'
        + '<td style="padding:7px 8px;' + fw + '">' + r.label + (mine ? ' ◀' : '') + '</td>'
        + '<td style="padding:7px 8px;text-align:center;' + fw + '">' + r.r10 + '%</td>'
        + '<td style="padding:7px 8px;text-align:center;' + fw + '">' + r.r20 + '%</td>'
        + '<td style="padding:7px 8px;text-align:center;' + fw + '">' + r.r30 + '%</td>'
        + '</tr>';
    });
    return '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px">'
      + '<thead><tr style="background:rgba(255,107,157,0.1)">'
      + '<th style="padding:8px;text-align:left;border-bottom:1px solid rgba(255,255,255,0.1);color:var(--label2)">소득구간</th>'
      + '<th style="padding:8px;text-align:center;border-bottom:1px solid rgba(255,255,255,0.1);color:var(--label2)">10년</th>'
      + '<th style="padding:8px;text-align:center;border-bottom:1px solid rgba(255,255,255,0.1);color:var(--label2)">20년</th>'
      + '<th style="padding:8px;text-align:center;border-bottom:1px solid rgba(255,255,255,0.1);color:var(--label2)">30년</th>'
      + '</tr></thead>'
      + '<tbody>' + tbody + '</tbody>'
      + '</table></div>';
  }

  // DTI 한도가 LTV·상품 한도보다 크면 실제로 쓰이지 않는 큰 숫자라 '여유 있음'으로 보여준다.
  function formatDtiLimitText(dtiLimit, ltvLimit, maxLimit) {
    if (!Number.isFinite(dtiLimit)) return '미반영';
    const binding = Math.min(Number(ltvLimit) || Infinity, Number(maxLimit) || Infinity);
    if (Number.isFinite(binding) && dtiLimit > binding) return '여유 있음';
    return formatLimit(dtiLimit);
  }

  let lastNbIncomeLimit = 20000;
  function nbIncomeLimitLabel() {
    return lastNbIncomeLimit === 13000 ? '13,000만 (외벌이 1.3억)' : '20,000만 (맞벌이 2억)';
  }

  function buildNewbornFailHtml(income, asset, price, house, nbHouseOk, nbIncomeOk, nbAssetOk, nbPriceOk, tagsOnly,
                                 dHouseOk, dAssetOk, dIncomeOk, dPriceOk, dIncomeLimit, dPriceLimit,
                                 bHouseOk, bIncomeOk, bPriceOk, bIncomeLimit) {
    var failNb = [];
    if (!nbHouseOk)  failNb.push('주택상황 (' + house + '): 무주택·생애최초·1주택(대환 목적)만 받을 수 있어요');
    if (!nbIncomeOk) failNb.push('소득 ' + income.toLocaleString() + '만 > ' + nbIncomeLimitLabel());
    if (!nbAssetOk)  failNb.push('순자산 ' + asset + '억 > 5.11억');
    if (!nbPriceOk)  failNb.push('주택가격 ' + price + '억 > 9억');
    var failTags = failNb.map(function(r) { return '<span class="tag fail">✗ ' + r + '</span>'; }).join('');
    if (tagsOnly) return failTags;

    // 디딤돌 미해당 사유
    var failD = buildFailD(dHouseOk, dAssetOk, dIncomeOk, dPriceOk, asset, income, dIncomeLimit, price, dPriceLimit, house);
    var failDTags = failD.map(function(r) { return '<span class="tag fail">✗ ' + r + '</span>'; }).join('');

    // 보금자리론 미해당 사유
    var failB = [];
    if (!bHouseOk)  failB.push('주택상황 (' + house + '): 1주택 이상은 받을 수 없어요');
    if (!bIncomeOk) failB.push('소득 ' + income.toLocaleString() + '만 > ' + bIncomeLimit.toLocaleString() + '만');
    if (!bPriceOk)  failB.push('주택가격 ' + price + '억 > 6억');
    var failBTags = failB.map(function(r) { return '<span class="tag fail">✗ ' + r + '</span>'; }).join('');

    return '<div class="result-header-area"><div class="result-badge-wrap">'
      + '<div class="result-icon grey">' + icon('landmark', 28) + '</div>'
      + '<div><div class="result-option-label grey">ALTERNATIVE</div><div class="result-title">시중은행</div></div>'
      + '</div></div>'
      + '<div class="result-tagline grey-border">입력하신 조건은 주택기금 대출 요건을 충족하지 않습니다. 시중은행을 알아봐주세요.</div>'
      + '<div class="result-spacer"></div>'
      + '<div class="group-label">자격 검토</div>'
      + '<div class="result-group">'
      + '<div class="tag-section-label">신생아 특례 미해당 사유</div><div class="tags">' + failTags + '</div>'
      + '<div style="height:8px"></div>'
      + '<div class="tag-section-label">디딤돌 미해당 사유</div><div class="tags">' + failDTags + '</div>'
      + '<div style="height:8px"></div>'
      + '<div class="tag-section-label">보금자리론 미해당 사유</div><div class="tags">' + failBTags + '</div>'
      + '</div>'
      + '<div class="result-spacer"></div>'
      + noticeHtml()
      + '<div class="result-spacer-sm"></div>'
      + '<button class="btn-restart" onclick="confirmRestart()">' + icon('rotateCcw', 16) + ' 처음부터 다시하기</button>';
  }

  function productHeroMetricsHtml(rateHtml, limitHtml) {
    return '<div class="product-hero-metrics">'
      + '<div class="product-hero-metric"><span>적용 금리</span><strong>' + rateHtml + '</strong></div>'
      + '<div class="product-hero-metric"><span>예상 한도</span><strong>' + limitHtml + '</strong></div>'
      + '</div>';
  }

  function buildNewbornHtml(o) {
    var newbornOk = o.newbornOk, didimdolOk = o.didimdolOk, bogeumjariOk = o.bogeumjariOk;
    var income = o.income, price = o.price, asset = o.asset;
    var household = o.household, house = o.house, children = o.children, region = o.region, otherLoanInterest = o.otherLoanInterest || 0;
    var nbRate = o.nbRate, nbLtvLimit = o.nbLtvLimit, nbMaxLimit = o.nbMaxLimit, nbFinalLimit = o.nbFinalLimit, nbDtiLimit = o.nbDtiLimit;
    var nbHouseOk = o.nbHouseOk, nbIncomeOk = o.nbIncomeOk, nbAssetOk = o.nbAssetOk, nbPriceOk = o.nbPriceOk;
    var dLtvLimit = o.dLtvLimit, dMaxLimit = o.dMaxLimit, dFinalLimit = o.dFinalLimit, dDtiLimit = o.dDtiLimit;
    var dIncomeLimit = o.dIncomeLimit, dPriceLimit = o.dPriceLimit;
    var bLtvLimit = o.bLtvLimit, bMaxLimit = o.bMaxLimit, bFinalLimit = o.bFinalLimit, bIncomeLimit = o.bIncomeLimit, bDtiLimit = o.bDtiLimit;
    var rateInfo = nbRate || getNewbornRate(income);
    var nbDisplayLimit = getRoomDeductionState('newborn', nbFinalLimit, income, price, house, region, null, true, household).finalLimit;
    var dDisplayLimit = getRoomDeductionState('didimdol', dFinalLimit, income, price, house, region, null, true, household).finalLimit;

    var tabs = [];
    if (newbornOk)    tabs.push('newborn');
    if (didimdolOk)   tabs.push('didimdol');
    if (bogeumjariOk) tabs.push('bogeumjari');
    var firstTab = tabs[0];
    var eligibleLabels = [];
    if (newbornOk) eligibleLabels.push('신생아 특례');
    if (didimdolOk) eligibleLabels.push('디딤돌');
    if (bogeumjariOk) eligibleLabels.push('보금자리론');
    var eligibleBadges = '';
    if (newbornOk) eligibleBadges += '<span class="result-eligibility-badge nb">신생아 디딤돌</span>';
    if (didimdolOk) eligibleBadges += '<span class="result-eligibility-badge blue">디딤돌 대출</span>';
    if (bogeumjariOk) eligibleBadges += '<span class="result-eligibility-badge green">보금자리론</span>';
    var eligibleTitle = eligibleLabels.length > 1
      ? eligibleLabels.length + '개 상품을 비교해 보세요'
      : '상품을 비교해 보세요';

    // 탭 버튼 HTML
    function makeTabBtn(id, badge, name, limit, colorCls) {
      var isFirst = id === firstTab;
      var cls = 'result-tab' + (isFirst ? ' is-active' : '');
      return '<button class="' + cls + '" data-tab="' + id + '" onclick="switchTab3(this.dataset.tab)">'
        + '<span class="result-tab-badge">' + badge + '</span>'
        + '<span class="result-tab-name">' + name + '</span>'
        + '</button>';
    }

    var tabsHtml = '<div class="result-tabs" id="tabs3-wrap" data-active-product="' + firstTab + '" style="--tabs-count:' + tabs.length + ';--active-index:0"><span class="result-tabs-indicator" aria-hidden="true"></span>';
    if (newbornOk)    tabsHtml += makeTabBtn('newborn',    '금리 최저', '신생아 디딤돌',  '<span class="room-sync-newborn">' + formatLimit(nbDisplayLimit) + '</span>', 'nb');
    if (didimdolOk)   tabsHtml += makeTabBtn('didimdol',   newbornOk ? '차선책' : '금리 낮음', '디딤돌 대출', '<span class="room-sync-didimdol">' + formatLimit(dDisplayLimit) + '</span>', 'blue');
    if (bogeumjariOk) tabsHtml += makeTabBtn('bogeumjari', (newbornOk || didimdolOk) ? '한도 우위' : '추천', '보금자리론', formatLimit(bFinalLimit), 'green');
    tabsHtml += '</div>';

    // 신생아 패널
    var paneNewborn = '';
    if (newbornOk) {
      paneNewborn = '<div class="tab-pane3' + (firstTab === 'newborn' ? ' active' : '') + '" id="pane3-newborn">'
        + '<div class="newborn-hero"><div class="newborn-hero-badge">👶 신생아 특례 핵심 혜택</div><div class="newborn-hero-text">내 소득구간 특례금리 ' + rateInfo.min + '~' + rateInfo.max + '%</div><div class="newborn-hero-sub">' + rateInfo.label + ' 구간 기준 · 특례금리 기본 5년 적용<br>추가 출산 시 1명당 5년 연장 (최장 15년)</div>'
        + productHeroMetricsHtml(rateInfo.min + '~' + rateInfo.max + '%', '<span class="room-sync-newborn">' + formatLimit(nbDisplayLimit) + '</span>') + '</div>'
        + '<div class="result-spacer-sm"></div>'
        + newbornLimitCardHtml(nbLtvLimit, nbMaxLimit, nbFinalLimit, price, house, nbRate.max30, income, household, region, nbDtiLimit, otherLoanInterest)
        + '<div class="result-spacer"></div>'
        + '<div class="group-label">충족 조건</div>'
        + '<div class="result-group"><div class="tag-section"><div class="tags">'
        + '<span class="tag pass">✓ 주택상황 (' + house + ')</span>'
        + '<span class="tag pass">✓ 소득 ' + income.toLocaleString() + '만 ≤ ' + nbIncomeLimitLabel() + '</span>'
        + '<span class="tag pass">✓ 순자산 ' + asset + '억 ≤ 5.11억</span>'
        + '<span class="tag pass">✓ 주택가격 ' + price + '억 ≤ 9억</span>'
        + '</div></div></div>'
        + '<div class="result-spacer"></div>'
        + '<div class="group-label">소득별 금리 (소득구간: ' + rateInfo.label + ')</div>'
        + '<div class="result-group">' + newbornRateTableHtml(income)
        + '<div class="limit-reason" style="margin-top:8px">※ 특례금리 기본 5년 · 추가출산 +5년(최장 15년) · 취급은행: 우리·신한·국민·농협·하나</div></div>'
        + '<div class="result-spacer"></div>'
        + newbornFaqHtml()
        + '<div class="result-spacer"></div>'
        + '<div class="group-label">상환방식</div>'
        + repayHtml('didimdol')
        + '</div>';
    }

    // 디딤돌 패널
    var paneDidimdol = '';
    if (didimdolOk) {
      paneDidimdol = '<div class="tab-pane3' + (firstTab === 'didimdol' ? ' active' : '') + '" id="pane3-didimdol">'
        + '<div class="didimdol-hero"><div class="didimdol-hero-badge">✨ 디딤돌 핵심 혜택</div><div class="didimdol-hero-text">시중 주담대보다 낮은 정책 금리예요</div><div class="didimdol-hero-sub">정부 지원 정책 상품으로 시중 주담대보다 훨씬 낮은 금리를 받을 수 있습니다.</div>'
        + productHeroMetricsHtml(getDidimdolRateLabel(household, house), '<span class="room-sync-didimdol">' + formatLimit(dDisplayLimit) + '</span>') + '</div>'
        + '<div class="result-spacer-sm"></div>'
        + limitCardHtml('blue', dLtvLimit, dMaxLimit, dFinalLimit, price, household, house, children, region, income, dDtiLimit, otherLoanInterest)
        + '<div class="result-spacer"></div>'
        + '<div class="group-label">충족 조건</div>'
        + '<div class="result-group"><div class="tag-section"><div class="tags">'
        + '<span class="tag pass">✓ 주택상황 (' + house + ')</span>'
        + '<span class="tag pass">✓ 순자산 ' + asset + '억 ≤ 5.11억</span>'
        + '<span class="tag pass">✓ 소득 ' + income.toLocaleString() + '만 ≤ ' + dIncomeLimit.toLocaleString() + '만</span>'
        + '<span class="tag pass">✓ 주택가격 ' + price + '억 ≤ ' + dPriceLimit + '억</span>'
        + '</div></div></div>'
        + '<div class="result-spacer"></div>'
        + '<div class="group-label">상환방식</div>'
        + repayHtml('didimdol')
        + '</div>';
    }

    // 보금자리론 패널
    var paneBogeumjari = '';
    if (bogeumjariOk) {
      paneBogeumjari = '<div class="tab-pane3' + (firstTab === 'bogeumjari' ? ' active' : '') + '" id="pane3-bogeumjari">'
        + '<div class="bogeumjari-hero"><div class="bogeumjari-hero-badge">✨ 보금자리론 핵심 혜택</div><div class="bogeumjari-hero-text">DSR 규제는 적용 제외예요</div><div class="bogeumjari-hero-sub">장기 고정금리로 비교적 안정적으로 이용할 수 있습니다.<br>다만 소득·기타부채 기준 DTI는 한도 계산에 반영됩니다.</div>'
        + productHeroMetricsHtml(getBogeumRateLabel(), '<span data-bogeum-info-limit>' + formatLimit(bFinalLimit) + '</span>') + '</div>'
        + '<div class="result-spacer-sm"></div>'
        + limitCardHtml('green', bLtvLimit, bMaxLimit, bFinalLimit, price, household, house, children, region, income, bDtiLimit, otherLoanInterest)
        + '<div class="result-spacer"></div>'
        + '<div class="group-label">충족 조건</div>'
        + '<div class="result-group"><div class="tag-section"><div class="tags">'
        + '<span class="tag pass">✓ 주택상황 (' + house + ')</span>'
        + '<span class="tag pass">✓ 주택가격 ' + price + '억 ≤ 6억</span>'
        + '<span class="tag pass">✓ 소득 ' + income.toLocaleString() + '만 ≤ ' + bIncomeLimit.toLocaleString() + '만</span>'
        + '</div></div></div>'
        + '<div class="result-spacer"></div>'
        + '<div class="group-label">상환방식</div>'
        + repayHtml('bogeumjari')
        + '</div>';
    }

    // 신생아 특례 미해당 사유 블록 (다른 상품은 해당되지만 신생아만 미해당인 경우)
    var nbFailBlock = '';
    if (!newbornOk) {
      var failNbTags = [];
      if (!nbHouseOk)  failNbTags.push('주택상황 (' + house + '): 무주택·생애최초·1주택(대환 목적)만 받을 수 있어요');
      if (!nbIncomeOk) failNbTags.push('소득 ' + income.toLocaleString() + '만 > ' + nbIncomeLimitLabel());
      if (!nbAssetOk)  failNbTags.push('순자산 ' + asset + '억 > 5.11억');
      if (!nbPriceOk)  failNbTags.push('주택가격 ' + price + '억 > 9억');
      var nbFailTagsHtml = failNbTags.map(function(r) { return '<span class="tag fail">✗ ' + r + '</span>'; }).join('');
      nbFailBlock = '<div class="result-spacer"></div>'
        + '<div class="group-label">신생아 특례 미해당 사유</div>'
        + '<div class="result-group"><div class="tag-section"><div class="tags">' + nbFailTagsHtml + '</div></div></div>';
    }

    return '<div class="result-header-area"><div class="result-badge-wrap">'
      + '<div><div class="result-eligibility-badges">' + eligibleBadges + '</div><div class="result-title">' + eligibleTitle + '</div></div>'
      + '</div></div>'
      + tabsHtml
      + paneNewborn + paneDidimdol + paneBogeumjari
      + nbFailBlock
      + '<div class="result-spacer"></div>'
      + noticeHtml()
      + '<div class="result-spacer-sm"></div>'
      + '<button class="btn-restart" onclick="confirmRestart()">' + icon('rotateCcw', 16) + ' 처음부터 다시하기</button>';
  }

  // ── 상환 스케줄 카드 ──
  function scheduleCardHtml(uid, principal, colorCls) {
    const dotColor = colorCls === 'green' ? 'var(--green)' : colorCls === 'nb' ? '#ff6b9d' : 'var(--accent)';
    return `<div class="schedule-card" id="schedule-card-${uid}">
      <div class="schedule-card-head">
        <span class="schedule-card-title">월별 상환 스케줄</span>
        <span class="schedule-card-sub" id="schedule-sub-${uid}">—</span>
      </div>
      <div class="schedule-legend">
        <div class="schedule-legend-item"><div class="schedule-legend-dot" style="background:${dotColor}"></div>원금</div>
        <div class="schedule-legend-item"><div class="schedule-legend-dot" style="background:#ff9f0a"></div>이자</div>
      </div>
      <div class="schedule-table-wrap">
        <table class="schedule-table">
          <thead><tr><th>회차</th><th>원금</th><th>이자</th><th>납입액</th><th>잔액</th></tr></thead>
          <tbody id="schedule-body-${uid}"></tbody>
        </table>
      </div>
      <button class="schedule-expand-btn" id="schedule-expand-${uid}" onclick="toggleSchedule('${uid}')">
        <span id="schedule-expand-label-${uid}">전체 보기</span>
        <span id="schedule-expand-icon-${uid}">${icon('chevronDown', 14)}</span>
      </button>
      <div class="schedule-summary-row"><span>총 납입액</span><span id="schedule-total-${uid}">—</span></div>
      <div class="schedule-summary-row"><span>총 이자</span><span id="schedule-interest-${uid}" style="color:#ff9f0a">—</span></div>
    </div>`;
  }


  // ── 보금자리론 DTI 한도 계산 ──
  function getBogeumDtiLimit(region, house, income, price) {
    if (region !== '규제지역') return 60;
    // 규제지역이지만 예외 조건이면 60%
    const isFirstBuyer  = house === '생애최초';
    const isRealNeeds   = house === '무주택' && price <= 6 && income <= 7000; // 실수요자
    if (isFirstBuyer || isRealNeeds) return 60;
    return 50;
  }

  // 원리금균등 DTI 역산 대출원금
  function calcMaxLoanByDti(dtiLimit, annualIncome, otherInterestAnnual, annualRate, years, method) {
    const allowedAnnual = (dtiLimit / 100) * annualIncome - otherInterestAnnual;
    if (allowedAnnual <= 0) return 0;
    if (annualIncome <= 0) return Infinity;
    const r = annualRate / 12 / 100;
    const n = years * 12;
    const repayMethod = method || 'annuity';
    if (repayMethod === 'equal-principal') {
      // 공식 기준: 상환기간 전체의 연평균 원리금 = P × (12/n) × (1 + r(n+1)/2)
      const factor = (12 / n) * (1 + r * (n + 1) / 2);
      return factor > 0 ? allowedAnnual / factor : 0;
    }
    if (repayMethod === 'increasing') {
      const unitAnnual = calcIncreasingAvgAnnual(1, annualRate, years);
      return unitAnnual > 0 ? allowedAnnual / unitAnnual : 0;
    }
    if (r <= 0) return (allowedAnnual / 12) * n;
    // 월납 = P * r*(1+r)^n / ((1+r)^n - 1) → P 역산
    const factor = (r * Math.pow(1+r, n)) / (Math.pow(1+r, n) - 1);
    return (allowedAnnual / 12) / factor;
  }

  function getBogeumDtiLoanLimitEok(income, price, region, house, otherLoanInterest, annualRate, years, method) {
    const annualIncome = income * 10000;
    if (annualIncome <= 0) return Infinity;
    const dtiLimit = getBogeumDtiLimit(region, house, income, price);
    const principalWon = calcMaxLoanByDti(dtiLimit, annualIncome, (otherLoanInterest || 0) * 10000, annualRate, years, method);
    if (!Number.isFinite(principalWon)) return Infinity;
    return Math.max(0, principalWon / 100000000);
  }

  function getDidimdolDtiLoanLimitEok(income, otherLoanInterest, annualRate, years, method) {
    const annualIncome = income * 10000;
    if (annualIncome <= 0) return Infinity;
    const principalWon = calcMaxLoanByDti(60, annualIncome, (otherLoanInterest || 0) * 10000, annualRate, years, method);
    if (!Number.isFinite(principalWon)) return Infinity;
    return Math.max(0, principalWon / 100000000);
  }

  function getNewbornDtiLoanLimitEok(income, otherLoanInterest, annualRate, years, method) {
    return getDidimdolDtiLoanLimitEok(income, otherLoanInterest, annualRate, years, method);
  }

  function updateBogeumLimitUi(rateSection, finalLimit, dtiLimit) {
    const card = getRateLimitCard(rateSection);
    if (!card) return;
    const amountEl = card.querySelector('[data-bogeum-limit-amount]');
    const ltvEl = card.querySelector('[data-bogeum-limit-ltv]');
    const maxEl = card.querySelector('[data-bogeum-limit-max]');
    const dtiEl = card.querySelector('[data-bogeum-limit-dti]');
    const noteEl = card.querySelector('[data-bogeum-limit-note]');
    const pane = rateSection.closest('.tab-pane, .tab-pane3');
    const infoLimitEl = pane ? pane.querySelector('[data-bogeum-info-limit]') : null;
    const barWrap = getLimitLoanBar(card);

    const ltvLimit = parseFloat(card.dataset.bogeumLtvLimit || 0);
    const maxLimit = parseFloat(card.dataset.bogeumMaxLimit || 0);
    const price = parseFloat(card.dataset.bogeumPrice || 0);
    const income = parseFloat(card.dataset.bogeumIncome || 0);
    const region = card.dataset.bogeumRegion || '';
    const house = card.dataset.bogeumHouse || '';
    const otherLoan = parseFloat(card.dataset.bogeumOtherLoan || 0);
    const appliedValue = Math.min(ltvLimit, maxLimit, Number.isFinite(dtiLimit) ? dtiLimit : Infinity);
    const dtiLimitPct = getBogeumDtiLimit(region, house, income, price);
    const houseLabel = house === '생애최초' ? '생애최초' : '일반';
    const beforeLimit = Math.min(ltvLimit, maxLimit);

    if (amountEl) {
      amountEl.dataset.motionTarget = String(Math.round(finalLimit * 100000000));
      setAnimatedAmount(amountEl, finalLimit * 100000000, formatLimitWon);
    }
    if (infoLimitEl) infoLimitEl.textContent = formatLimit(finalLimit);
    if (barWrap) animateLoanBar(barWrap.dataset.loanBarUid, finalLimit, parseFloat(barWrap.dataset.loanBarPrice || price));
    if (ltvEl) ltvEl.className = 'breakdown-val' + (appliedValue === ltvLimit ? ' applied green' : '');
    if (maxEl) maxEl.className = 'breakdown-val' + (appliedValue === maxLimit ? ' applied green' : '');
    if (dtiEl) {
      dtiEl.textContent = formatDtiLimitText(dtiLimit, ltvLimit, maxLimit);
      dtiEl.className = 'breakdown-val' + (Number.isFinite(dtiLimit) && appliedValue === dtiLimit ? ' applied green' : '');
    }
    if (noteEl) {
      if (Number.isFinite(dtiLimit) && appliedValue === dtiLimit) {
        noteEl.innerHTML = `DTI ${dtiLimitPct}% 기준 적용 · 소득/기타부채 기준 최대 <em>${formatLimit(dtiLimit)}</em>`;
      } else if (appliedValue === ltvLimit) {
        noteEl.innerHTML = `LTV ${Math.round(ltvLimit/price*100)}% 기준 적용 · 주택가격 <em>${price}억 × ${Math.round(ltvLimit/price*100)}%</em> = <em>${formatLimit(ltvLimit)}</em>`;
      } else {
        noteEl.innerHTML = `상품 한도 기준 적용 · <em>${houseLabel}</em> 가구 최대 한도 <em>${formatLimit(maxLimit)}</em>`;
      }
    }
  }

  function updateDidimdolLimitUi(rateSection, finalLimit, dtiLimit) {
    const card = getRateLimitCard(rateSection);
    if (!card) return;
    const amountEl = card.querySelector('[data-didimdol-limit-amount]');
    const ltvEl = card.querySelector('[data-didimdol-limit-ltv]');
    const maxEl = card.querySelector('[data-didimdol-limit-max]');
    const dtiEl = card.querySelector('[data-didimdol-limit-dti]');
    const noteEl = card.querySelector('[data-didimdol-limit-note]');
    const pane = rateSection.closest('.tab-pane, .tab-pane3');
    const barWrap = getLimitLoanBar(card);
    const roomBox = card.querySelector('[data-room-card="true"]');

    const ltvLimit = parseFloat(card.dataset.didimdolLtvLimit || 0);
    const maxLimit = parseFloat(card.dataset.didimdolMaxLimit || 0);
    const price = parseFloat(card.dataset.didimdolPrice || 0);
    const income = parseFloat(card.dataset.didimdolIncome || 0);
    const region = card.dataset.didimdolRegion || '';
    const house = card.dataset.didimdolHouse || '';
    const appliedValue = Math.min(ltvLimit, maxLimit, Number.isFinite(dtiLimit) ? dtiLimit : Infinity);
    const desiredOn = roomBox ? roomBox.dataset.roomDesiredOn !== '0' : true;
    const regionKey = roomBox ? (roomBox.dataset.roomRegionKey || null) : null;
    const roomState = getRoomDeductionState('didimdol', finalLimit, income, price, house, region, regionKey, desiredOn, card.dataset.didimdolHousehold || '');
    const displayLimit = roomState.finalLimit;

    if (amountEl) {
      amountEl.dataset.motionTarget = String(Math.round(displayLimit * 100000000));
      setAnimatedAmount(amountEl, displayLimit * 100000000, formatLimitWon);
    }
    document.querySelectorAll('.room-sync-didimdol').forEach(function(el) {
      el.textContent = formatLimit(displayLimit);
    });
    if (barWrap) animateLoanBar(barWrap.dataset.loanBarUid, displayLimit, parseFloat(barWrap.dataset.loanBarPrice || price));
    if (ltvEl) ltvEl.className = 'breakdown-val' + (appliedValue === ltvLimit ? ' applied' : '');
    if (maxEl) maxEl.className = 'breakdown-val' + (appliedValue === maxLimit ? ' applied' : '');
    if (dtiEl) {
      dtiEl.textContent = formatDtiLimitText(dtiLimit, ltvLimit, maxLimit);
      dtiEl.className = 'breakdown-val' + (Number.isFinite(dtiLimit) && appliedValue === dtiLimit ? ' applied' : '');
    }
    if (noteEl) {
      if (Number.isFinite(dtiLimit) && appliedValue === dtiLimit) {
        noteEl.innerHTML = `DTI 60% 기준 적용 · 소득/기타부채 기준 최대 <em>${formatLimit(dtiLimit)}</em>`;
      } else if (appliedValue === ltvLimit) {
        noteEl.innerHTML = `LTV ${Math.round(ltvLimit/price*100)}% 기준 적용 · 주택가격 <em>${price}억 × ${Math.round(ltvLimit/price*100)}%</em> = <em>${formatLimit(ltvLimit)}</em>`;
      } else {
        noteEl.innerHTML = `상품 한도 기준 적용 · 최대 한도 <em>${formatLimit(maxLimit)}</em>`;
      }
    }

    if (roomBox) {
      roomBox.dataset.baseLimit = String(finalLimit);
      roomBox.dataset.roomDesiredOn = roomState.checked ? '1' : '0';
      roomBox.dataset.roomRegionKey = roomState.key;
      const toggle = roomBox.querySelector('[id^="room-toggle-"]');
      const regionSelect = roomBox.querySelector('[id^="room-region-"]');
      const deductEl = roomBox.querySelector('[id^="room-deduct-"]');
      const baseEl = roomBox.querySelector('[id^="room-base-"]');
      const finalEl = roomBox.querySelector('[id^="room-final-"]');
      const roomNoteEl = roomBox.querySelector('[id^="room-note-"]');
      if (toggle) toggle.checked = roomState.checked;
      if (regionSelect) regionSelect.value = roomState.key;
      if (deductEl) deductEl.textContent = roomState.deduction > 0 ? '-' + formatRoomDeductionAmount(roomState.deduction) : '미적용';
      if (baseEl) baseEl.textContent = formatLimit(finalLimit);
      if (finalEl) finalEl.textContent = formatLimit(displayLimit);
      if (roomNoteEl) roomNoteEl.textContent = roomState.note;
    }
  }

  function updateNewbornLimitUi(rateSection, finalLimit, dtiLimit) {
    const card = getRateLimitCard(rateSection);
    if (!card) return;
    const amountEl = card.querySelector('[data-newborn-limit-amount]');
    const ltvEl = card.querySelector('[data-newborn-limit-ltv]');
    const maxEl = card.querySelector('[data-newborn-limit-max]');
    const dtiEl = card.querySelector('[data-newborn-limit-dti]');
    const noteEl = card.querySelector('[data-newborn-limit-note]');
    const barWrap = getLimitLoanBar(card);
    const roomBox = card.querySelector('[data-room-card="true"]');

    const ltvLimit = parseFloat(card.dataset.newbornLtvLimit || 0);
    const maxLimit = parseFloat(card.dataset.newbornMaxLimit || 0);
    const price = parseFloat(card.dataset.newbornPrice || 0);
    const income = parseFloat(card.dataset.newbornIncome || 0);
    const region = card.dataset.newbornRegion || '';
    const house = card.dataset.newbornHouse || '';
    const appliedValue = Math.min(ltvLimit, maxLimit, Number.isFinite(dtiLimit) ? dtiLimit : Infinity);
    const desiredOn = roomBox ? roomBox.dataset.roomDesiredOn !== '0' : true;
    const regionKey = roomBox ? (roomBox.dataset.roomRegionKey || null) : null;
    const roomState = getRoomDeductionState('newborn', finalLimit, income, price, house, region, regionKey, desiredOn, card.dataset.newbornHousehold || '');
    const displayLimit = roomState.finalLimit;

    if (amountEl) {
      amountEl.dataset.motionTarget = String(Math.round(displayLimit * 100000000));
      setAnimatedAmount(amountEl, displayLimit * 100000000, formatLimitWon);
    }
    document.querySelectorAll('.room-sync-newborn').forEach(function(el) {
      el.textContent = formatLimit(displayLimit);
    });
    if (barWrap) animateLoanBar(barWrap.dataset.loanBarUid, displayLimit, parseFloat(barWrap.dataset.loanBarPrice || price));
    if (ltvEl) ltvEl.className = 'breakdown-val' + (appliedValue === ltvLimit ? ' applied nb' : '');
    if (maxEl) maxEl.className = 'breakdown-val' + (appliedValue === maxLimit ? ' applied nb' : '');
    if (dtiEl) {
      dtiEl.textContent = formatDtiLimitText(dtiLimit, ltvLimit, maxLimit);
      dtiEl.className = 'breakdown-val' + (Number.isFinite(dtiLimit) && appliedValue === dtiLimit ? ' applied nb' : '');
    }
    if (noteEl) {
      if (Number.isFinite(dtiLimit) && appliedValue === dtiLimit) {
        noteEl.innerHTML = `DTI 60% 기준 적용 · 소득/기타부채 기준 최대 <em>${formatLimit(dtiLimit)}</em>`;
      } else if (appliedValue === ltvLimit) {
        noteEl.innerHTML = `LTV ${Math.round(ltvLimit/price*100)}% 기준 적용 · 주택가격 <em>${price}억 × ${Math.round(ltvLimit/price*100)}%</em> = <em>${formatLimit(ltvLimit)}</em>`;
      } else {
        noteEl.innerHTML = `상품 한도 기준 적용 · 최대 <em>${formatLimit(maxLimit)}</em>`;
      }
    }

    if (roomBox) {
      roomBox.dataset.baseLimit = String(finalLimit);
      roomBox.dataset.roomDesiredOn = roomState.checked ? '1' : '0';
      roomBox.dataset.roomRegionKey = roomState.key;
      const toggle = roomBox.querySelector('[id^="room-toggle-"]');
      const regionSelect = roomBox.querySelector('[id^="room-region-"]');
      const deductEl = roomBox.querySelector('[id^="room-deduct-"]');
      const baseEl = roomBox.querySelector('[id^="room-base-"]');
      const finalEl = roomBox.querySelector('[id^="room-final-"]');
      const roomNoteEl = roomBox.querySelector('[id^="room-note-"]');
      if (toggle) toggle.checked = roomState.checked;
      if (regionSelect) regionSelect.value = roomState.key;
      if (deductEl) deductEl.textContent = roomState.deduction > 0 ? '-' + formatRoomDeductionAmount(roomState.deduction) : '미적용';
      if (baseEl) baseEl.textContent = formatLimit(finalLimit);
      if (finalEl) finalEl.textContent = formatLimit(displayLimit);
      if (roomNoteEl) roomNoteEl.textContent = roomState.note;
    }
  }

  function syncBogeumDynamicLimit(sectionUid, annualRate, years, method) {
    const rateSection = document.querySelector('.rate-calc-section[data-uid="' + sectionUid + '"]');
    if (!rateSection || rateSection.dataset.color !== 'green') return null;
    const card = getRateLimitCard(rateSection);
    const amtEl = document.getElementById('mc-amt-' + sectionUid);
    if (!card || !amtEl) return null;

    const ltvLimit = parseFloat(card.dataset.bogeumLtvLimit || 0);
    const maxLimit = parseFloat(card.dataset.bogeumMaxLimit || 0);
    const price = parseFloat(card.dataset.bogeumPrice || 0);
    const income = parseFloat(card.dataset.bogeumIncome || 0);
    const region = card.dataset.bogeumRegion || '';
    const house = card.dataset.bogeumHouse || '';
    const otherLoan = parseFloat(card.dataset.bogeumOtherLoan || 0);
    const dtiLimit = getBogeumDtiLoanLimitEok(income, price, region, house, otherLoan, annualRate, years, method);
    const finalLimit = Math.min(ltvLimit, maxLimit, Number.isFinite(dtiLimit) ? dtiLimit : Infinity);

    updateBogeumLimitUi(rateSection, finalLimit, dtiLimit);
    const selectedPrincipal = syncLoanAmountControl(sectionUid, finalLimit * 100000000, { preserve: true });
    amtEl.dataset.principal = String(selectedPrincipal);
    animateLoanBar(sectionUid, selectedPrincipal / 100000000, price);
    syncRecommendCtaLoanPayload(card, selectedPrincipal / 100000000);
    return { finalLimit, selectedPrincipal, dtiLimit };
  }

  function syncDidimdolDynamicLimit(sectionUid, annualRate, years, method) {
    const rateSection = document.querySelector('.rate-calc-section[data-uid="' + sectionUid + '"]');
    if (!rateSection || rateSection.dataset.color !== 'blue') return null;
    const card = getRateLimitCard(rateSection);
    const amtEl = document.getElementById('mc-amt-' + sectionUid);
    if (!card || !amtEl) return null;

    const ltvLimit = parseFloat(card.dataset.didimdolLtvLimit || 0);
    const maxLimit = parseFloat(card.dataset.didimdolMaxLimit || 0);
    const income = parseFloat(card.dataset.didimdolIncome || 0);
    const otherLoan = parseFloat(card.dataset.didimdolOtherLoan || 0);
    const dtiLimit = getDidimdolDtiLoanLimitEok(income, otherLoan, annualRate, years, method);
    const finalLimit = Math.min(ltvLimit, maxLimit, Number.isFinite(dtiLimit) ? dtiLimit : Infinity);
    const roomBox = card.querySelector('[data-room-card="true"]');
    const desiredOn = roomBox ? roomBox.dataset.roomDesiredOn !== '0' : true;
    const regionKey = roomBox ? (roomBox.dataset.roomRegionKey || null) : null;
    const roomState = getRoomDeductionState(
      'didimdol',
      finalLimit,
      income,
      parseFloat(card.dataset.didimdolPrice || 0),
      card.dataset.didimdolHouse || '',
      card.dataset.didimdolRegion || '',
      regionKey,
      desiredOn,
      card.dataset.didimdolHousehold || ''
    );

    updateDidimdolLimitUi(rateSection, finalLimit, dtiLimit);
    const selectedPrincipal = syncLoanAmountControl(sectionUid, roomState.finalLimit * 100000000, { preserve: true });
    amtEl.dataset.principal = String(selectedPrincipal);
    animateLoanBar(sectionUid, selectedPrincipal / 100000000, parseFloat(card.dataset.didimdolPrice || 0));
    syncRecommendCtaLoanPayload(card, selectedPrincipal / 100000000);
    return { finalLimit, displayLimit: roomState.finalLimit, selectedPrincipal, dtiLimit };
  }

  function syncNewbornDynamicLimit(sectionUid, annualRate, years, method) {
    const rateSection = document.querySelector('.rate-calc-section[data-uid="' + sectionUid + '"]');
    if (!rateSection || rateSection.dataset.color !== 'nb') return null;
    const card = getRateLimitCard(rateSection);
    const amtEl = document.getElementById('mc-amt-' + sectionUid);
    if (!card || !amtEl) return null;

    const ltvLimit = parseFloat(card.dataset.newbornLtvLimit || 0);
    const maxLimit = parseFloat(card.dataset.newbornMaxLimit || 0);
    const income = parseFloat(card.dataset.newbornIncome || 0);
    const otherLoan = parseFloat(card.dataset.newbornOtherLoan || 0);
    const dtiLimit = getNewbornDtiLoanLimitEok(income, otherLoan, annualRate, years, method);
    const finalLimit = Math.min(ltvLimit, maxLimit, Number.isFinite(dtiLimit) ? dtiLimit : Infinity);
    const roomBox = card.querySelector('[data-room-card="true"]');
    const desiredOn = roomBox ? roomBox.dataset.roomDesiredOn !== '0' : true;
    const regionKey = roomBox ? (roomBox.dataset.roomRegionKey || null) : null;
    const roomState = getRoomDeductionState(
      'newborn',
      finalLimit,
      income,
      parseFloat(card.dataset.newbornPrice || 0),
      card.dataset.newbornHouse || '',
      card.dataset.newbornRegion || '',
      regionKey,
      desiredOn,
      card.dataset.newbornHousehold || ''
    );

    updateNewbornLimitUi(rateSection, finalLimit, dtiLimit);
    const selectedPrincipal = syncLoanAmountControl(sectionUid, roomState.finalLimit * 100000000, { preserve: true });
    amtEl.dataset.principal = String(selectedPrincipal);
    animateLoanBar(sectionUid, selectedPrincipal / 100000000, parseFloat(card.dataset.newbornPrice || 0));
    syncRecommendCtaLoanPayload(card, selectedPrincipal / 100000000);
    return { finalLimit, displayLimit: roomState.finalLimit, selectedPrincipal, dtiLimit };
  }

  function syncRecommendCtaLoanPayload(card, selectedLoanEok) {
    // The optional map CTA must never interrupt the core loan calculation flow.
    if (typeof window.updateRecommendCtaLoanPayload === 'function') {
      window.updateRecommendCtaLoanPayload(card, selectedLoanEok);
    }
  }

  // 체증식 초기 평균 원리금 산출 (초기 10년 또는 5년 평균)
  function calcIncreasingAvgAnnual(principal, annualRate, years) {
    const r = annualRate / 12 / 100;
    const n = years * 12;
    const a = 2 * principal / (n * (n + 1));
    const avgMonths = years <= 10 ? 5 * 12 : 10 * 12;
    let total = 0;
    for (let i = 1; i <= avgMonths; i++) {
      const remaining = principal - a * (i - 1) * i / 2;
      total += a * i + remaining * r;
    }
    return (total / avgMonths) * 12;
  }

  // 원금균등 1회차 연간 원리금 (가장 높은 시점 = 보수적)
  function calcEqualPrincipalFirstAnnual(principal, annualRate, years) {
    const n = years * 12;
    const r = annualRate / 12 / 100;
    return ((principal / n) + principal * r) * 12;
  }

  // ── 디딤돌 금리 범위 (household·house 기반) ──
  function getDidimdolRateLabel(household, house) {
    if (household === '신혼' || house === '생애최초') return '2.55~3.85%';
    return '2.85~4.15%';
  }

  // ── LTV 계산 헬퍼 ──
  // region: '규제지역' | '수도권' | '지방'
  // house: '생애최초' | 기타
  function getFundLtvRate(region, house, product) {
    const isFirstBuyer = house === '생애최초';
    const safeRegion   = region || '지방'; // null 방어
    const isMetroOrReg = safeRegion === '규제지역' || safeRegion === '수도권';

    if (product === 'bogeumjari') {
      if (isFirstBuyer) return isMetroOrReg ? 0.70 : 0.80; // 생애최초: 비수도권·비규제 80%, 수도권·규제 70%
      return safeRegion === '규제지역' ? 0.60 : 0.70;       // 일반: 규제지역 60%, 그외 70%
    }
    if (product === 'didimdol' || product === 'newborn') {
      if (isFirstBuyer) return isMetroOrReg ? 0.70 : 0.80;
      return 0.70;
    }
    return 0.70;
  }

  function renderResultLoading() {
    const resultContent = document.getElementById('resultContent');
    if (!resultContent) return;
    resultContent.innerHTML = `
      <div class="result-header-area">
        <div class="result-badge-wrap">
          <div class="result-icon blue">${icon('sparkle', 28)}</div>
          <div>
            <div class="result-option-label blue">계산 중</div>
            <div class="result-title">대출 조건을 확인하고 있어요</div>
          </div>
        </div>
      </div>
      <div class="result-group">
        <div class="db-skeleton-shimmer" style="height:18px;border-radius:999px;margin-bottom:12px"></div>
        <div class="db-skeleton-shimmer" style="height:88px;border-radius:18px;margin-bottom:12px"></div>
        <div class="db-skeleton-shimmer" style="height:160px;border-radius:18px"></div>
      </div>
    `;
  }

  const calcLoanResultCache = new Map();

  function getCalcLoanPayload(income, price, asset, otherLoanInterest) {
    const coupleIncome = getCoupleIncomeValues();
    return {
      loanType: 'fund',
      income,
      applicantIncome: coupleIncome.applicantIncome,
      spouseIncome: coupleIncome.spouseIncome,
      price,
      asset,
      otherLoanInterest: otherLoanInterest || 0,
      household: answers.household,
      house: answers.house,
      children: answers.children,
      region: answers.region,
      incomeType: answers.incomeType || 'salary',
      businessPeriod: answers.incomeType === 'business' ? answers.businessPeriod : null,
    };
  }

  function getCalcLoanCacheKey(payload) {
    return JSON.stringify(payload);
  }

  async function fetchCalcLoanResult(income, price, asset, otherLoanInterest) {
    const payload = getCalcLoanPayload(income, price, asset, otherLoanInterest);
    const key = getCalcLoanCacheKey(payload);
    if (calcLoanResultCache.has(key)) return calcLoanResultCache.get(key);

    const request = fetch('/api/calc-loan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
      .then(async response => {
        if (!response.ok) throw new Error('계산 결과를 불러오지 못했어요.');
        const data = await response.json();
        if (!data?.ok) throw new Error(data?.error || '계산 결과를 불러오지 못했어요.');
        return data;
      })
      .catch(error => {
        calcLoanResultCache.delete(key);
        throw error;
      });

    calcLoanResultCache.set(key, request);
    return request;
  }

  function readServerNumber(value, fallback) {
    return Number.isFinite(Number(value)) ? Number(value) : fallback;
  }

  function buildLocalIncomeProfile() {
    const incomeType = answers.incomeType === 'business' ? 'business' : 'salary';
    const businessPeriod = incomeType === 'business' ? answers.businessPeriod : null;
    if (incomeType !== 'business') return { incomeType, businessPeriod: null, label: '직장인 세전 연봉 합산', warnings: [] };
    const warnings = [
      '사업소득이 포함된 합산소득 기준으로 계산했어요.',
      '직장인 소득은 세전 연봉, 사업자·프리랜서 소득은 매출이 아니라 소득금액 기준이에요.',
    ];
    if (businessPeriod === 'under1y') warnings.push('사업기간이 짧으면 신고소득 자료가 부족해 실제 심사에서 추가 확인이 필요할 수 있어요.');
    else if (businessPeriod === 'over1y') warnings.push('신고소득 자료를 기준으로 인정소득이 확인될 수 있어요.');
    else if (businessPeriod === 'over2y') warnings.push('최근 신고소득 기준으로 심사되며, 은행 기준에 따라 인정액이 달라질 수 있어요.');
    warnings.push('실제 심사에서는 소득금액증명원·종합소득세 신고자료 등에 따라 인정소득이 달라질 수 있습니다.');
    return { incomeType, businessPeriod, label: '사업소득 포함 합산소득', warnings };
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function incomeProfileTriggerHtml(profile) {
    if (!profile || profile.incomeType !== 'business' || !Array.isArray(profile.warnings) || !profile.warnings.length) return '';
    return '<button class="income-profile-trigger" type="button" onclick="openIncomeProfileSheet()">'
      + '<span>사업자 소득 기준 안내</span>'
      + icon('info', 11)
      + '</button>';
  }

  function businessPeriodLabel(period) {
    if (period === 'under1y') return '1년 미만';
    if (period === 'over1y') return '1년 이상';
    if (period === 'over2y') return '2년 이상';
    return '선택 안 됨';
  }

  function formatOptionalEok(value) {
    const num = Number(value);
    if (!Number.isFinite(num) || num <= 0) return '없음';
    return num.toLocaleString(undefined, { maximumFractionDigits: 1 }) + '억';
  }

  function getOtherLoanSummaryText() {
    const source = {
      otherLoanNone: document.getElementById('otherLoanNone')?.checked,
      otherLoanPrincipal: document.getElementById('otherLoanPrincipal')?.value,
      otherLoanRate: document.getElementById('otherLoanRate')?.value,
      otherLoanYears: document.getElementById('otherLoanYears')?.value,
    };
    const noneChecked = source.otherLoanNone;
    const principal = parseFloat(source.otherLoanPrincipal) || 0;
    if (noneChecked || principal <= 0) return '없음';
    const rate = parseFloat(source.otherLoanRate);
    const years = parseInt(source.otherLoanYears, 10);
    const details = [formatOptionalEok(principal)];
    if (Number.isFinite(rate) && rate >= 0) details.push(rate.toFixed(1) + '%');
    if (Number.isFinite(years) && years > 0) details.push(years + '년');
    const annualInterest = calculateCurrentOtherLoanInterest();
    if (annualInterest > 0) details.push(`DTI 연 이자 약 ${annualInterest.toLocaleString()}만원 반영`);
    return details.join(' · ');
  }

  function getIncomeSummaryText() {
    const incomeValue = parseFloat(document.getElementById('income')?.value) || 0;
    const amountText = incomeValue > 0 ? incomeValue.toLocaleString() + '만원' : '미입력';
    if (usesCoupleIncome()) {
      const coupleIncome = getCoupleIncomeValues();
      const applicantText = coupleIncome.applicantIncome === null ? '미입력' : `${coupleIncome.applicantIncome.toLocaleString()}만원`;
      const spouseText = coupleIncome.spouseIncome === null ? '미입력' : `${coupleIncome.spouseIncome.toLocaleString()}만원`;
      return `본인 ${applicantText} · 배우자 ${spouseText} · 합산 ${amountText}`;
    }
    if (answers.incomeType === 'business') {
      return '사업소득 포함 · ' + businessPeriodLabel(answers.businessPeriod) + ' · ' + amountText;
    }
    return '직장인만 · ' + amountText;
  }

  function getRegionSummaryText() {
    const location = regionSelection.locationLabel;
    if (!location) return answers.region || '미선택';
    return regionSelection.uncertain
      ? `${location} · 규제지역 보수 적용`
      : `${location} · ${answers.region || '미선택'}`;
  }

  function getFundSummaryItems() {
    const priceValue = parseFloat(document.getElementById('price')?.value) || 0;
    const assetValue = parseFloat(document.getElementById('asset')?.value) || 0;
    return [
      { key: 'household', label: '가구조건', value: answers.household || '미선택', step: 1 },
      { key: 'house', label: '주택상황', value: answers.house || '미선택', step: 2 },
      { key: 'children', label: '자녀수', value: answers.children || '미선택', step: 3 },
      { key: 'region', label: '지역', value: getRegionSummaryText(), step: 4 },
      { key: 'income', label: '소득', value: getIncomeSummaryText(), step: 5 },
      { key: 'price', label: '주택가격', value: formatOptionalEok(priceValue), step: 6 },
      { key: 'asset', label: '순자산', value: formatOptionalEok(assetValue), step: 7 },
      { key: 'otherLoan', label: '기타대출', value: getOtherLoanSummaryText(), step: 8 },
    ];
  }

  function fundResultSummaryHtml() {
    const items = getFundSummaryItems();
    const compact = items
      .filter(item => ['price', 'income', 'region', 'house'].includes(item.key))
      .map(item => item.value)
      .join(' · ');
    return `
      <button class="fund-input-summary" type="button" onclick="openFundInputSheet()" aria-label="입력 조건 확인 및 수정">
        <span class="fund-input-summary-label">입력조건</span>
        <span class="fund-input-summary-text">${escapeHtml(compact)}</span>
        <span class="fund-input-summary-chevron">${icon('chevronDown', 12)}</span>
      </button>
    `;
  }

  function ensureFundInputSheet() {
    let overlay = document.getElementById('fundInputSheetOverlay');
    let sheet = document.getElementById('fundInputSheet');
    if (overlay && sheet) return { overlay, sheet };
    const app = document.querySelector('.app');
    if (!app) return {};
    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <div class="fund-input-sheet-overlay" id="fundInputSheetOverlay" onclick="closeFundInputSheet()"></div>
      <div class="fund-input-sheet" id="fundInputSheet" role="dialog" aria-modal="true" aria-labelledby="fundInputSheetTitle">
        <div class="fund-input-sheet-handle"></div>
        <div class="fund-input-sheet-head">
          <div>
            <div class="fund-input-sheet-kicker">입력 조건</div>
            <div class="fund-input-sheet-title" id="fundInputSheetTitle">수정할 항목을 선택해주세요</div>
          </div>
          <button class="fund-input-sheet-close" type="button" onclick="closeFundInputSheet()" aria-label="닫기">
            <span data-icon="x" data-icon-size="14"></span>
          </button>
        </div>
        <div class="fund-input-sheet-body" id="fundInputSheetBody"></div>
      </div>
    `;
    Array.from(wrap.children).forEach(node => app.appendChild(node));
    overlay = document.getElementById('fundInputSheetOverlay');
    sheet = document.getElementById('fundInputSheet');
    return { overlay, sheet };
  }

  function openFundInputSheet() {
    const { overlay, sheet } = ensureFundInputSheet();
    const body = document.getElementById('fundInputSheetBody');
    if (!overlay || !sheet || !body) return;
    const rows = getFundSummaryItems().map(item => {
      const disabled = item.step == null;
      const action = disabled
        ? '<span class="fund-input-sheet-static">결과에서 조정</span>'
        : '<button class="fund-input-sheet-edit" type="button" onclick="startFundEditAt(' + item.step + ')">수정</button>';
      return `
        <div class="fund-input-sheet-row">
          <div>
            <div class="fund-input-sheet-label">${escapeHtml(item.label)}</div>
            <div class="fund-input-sheet-value">${escapeHtml(item.value)}</div>
          </div>
          ${action}
        </div>
      `;
    }).join('');
    body.innerHTML = rows;
    overlay.style.display = 'block';
    sheet.style.display = 'flex';
    requestAnimationFrame(function() {
      overlay.classList.add('open');
      sheet.classList.add('open');
    });
    if (typeof window.renderIcons === 'function') window.renderIcons(sheet);
  }

  function closeFundInputSheet() {
    const overlay = document.getElementById('fundInputSheetOverlay');
    const sheet = document.getElementById('fundInputSheet');
    if (!overlay || !sheet) return;
    overlay.classList.remove('open');
    sheet.classList.remove('open');
    setTimeout(function() {
      overlay.style.display = 'none';
      sheet.style.display = 'none';
    }, 240);
  }

  function startFundEditAt(step) {
    closeFundInputSheet();
    isFundEditMode = true;
    loanType = 'fund';
    const storedSnapshot = getStoredFundInputSnapshot();
    if (step === 8 && storedSnapshot) {
      ['otherLoanPrincipal', 'otherLoanRate', 'otherLoanYears'].forEach(id => {
        const field = document.getElementById(id);
        if (field) field.value = storedSnapshot[id] ?? '';
      });
      const none = document.getElementById('otherLoanNone');
      if (none) none.checked = Boolean(storedSnapshot.otherLoanNone);
      toggleOtherLoanNone({ clearValues: false });
    }
    const bottomNav = document.getElementById('bottomNav');
    const progressWrap = document.getElementById('progressWrap');
    if (bottomNav) bottomNav.style.display = 'flex';
    if (progressWrap) progressWrap.style.display = 'block';
    syncFundEditNav();
    navigateTo(step, 'back');
    updateNextBtn();
  }

  window.openFundInputSheet = openFundInputSheet;
  window.closeFundInputSheet = closeFundInputSheet;
  window.startFundEditAt = startFundEditAt;

  function openIncomeProfileSheet() {
    const profile = latestIncomeProfile;
    const overlay = document.getElementById('incomeProfileOverlay');
    const sheet = document.getElementById('incomeProfileSheet');
    const list = document.getElementById('incomeProfileSheetList');
    const period = document.getElementById('incomeProfileSheetPeriod');
    if (!profile || profile.incomeType !== 'business' || !overlay || !sheet || !list) return;

    list.innerHTML = profile.warnings.map(w => '<li>' + escapeHtml(w) + '</li>').join('');
    if (period) period.textContent = businessPeriodLabel(profile.businessPeriod);
    overlay.style.display = 'block';
    sheet.style.display = 'flex';
    requestAnimationFrame(function() {
      overlay.classList.add('open');
      sheet.classList.add('open');
    });
  }

  function closeIncomeProfileSheet() {
    const overlay = document.getElementById('incomeProfileOverlay');
    const sheet = document.getElementById('incomeProfileSheet');
    if (!overlay || !sheet) return;
    overlay.classList.remove('open');
    sheet.classList.remove('open');
    setTimeout(function() {
      overlay.style.display = 'none';
      sheet.style.display = 'none';
    }, 220);
  }

  window.openIncomeProfileSheet = openIncomeProfileSheet;
  window.closeIncomeProfileSheet = closeIncomeProfileSheet;

  function renderResult(income, price, asset, otherLoanInterest) {
    latestFundInputSnapshot = collectFundCalculation();
    const resultContent = document.getElementById('resultContent');
    if (resultContent) resultContent.dataset.fundInputSnapshot = JSON.stringify(latestFundInputSnapshot);
    renderResultLoading();
    fetchCalcLoanResult(income, price, asset, otherLoanInterest)
      .then(serverCalc => renderResultLocal(income, price, asset, otherLoanInterest, serverCalc))
      .catch(() => renderResultLocal(income, price, asset, otherLoanInterest, null));
  }

  function renderResultLocal(income, price, asset, otherLoanInterest, serverCalc) {
    otherLoanInterest = otherLoanInterest || 0;
    const { household, house, children, region } = answers;
    const bottomNav = document.getElementById('bottomNav');
    const progressWrap = document.getElementById('progressWrap');
    if (bottomNav) bottomNav.style.display = 'none';
    if (progressWrap) progressWrap.style.display = 'none';

    // 신생아 여부
    const isNewborn = children === '신생아';
    const coupleIncome = getCoupleIncomeValues();
    const marriageIncomePolicyActive = Date.now() >= new Date(MARRIAGE_INCOME_POLICY_EFFECTIVE_DATE).getTime();
    const hasCoupleIncome = household === '신혼'
      && coupleIncome.applicantIncome !== null
      && coupleIncome.spouseIncome !== null;
    const passesIndividualIncome = limit => marriageIncomePolicyActive
      && hasCoupleIncome
      && Math.min(coupleIncome.applicantIncome, coupleIncome.spouseIncome) <= limit;

    // 신생아 특례 자격
    let nbHouseOk  = house === '무주택' || house === '생애최초' || house === '1주택(대환)';
    // 신생아 특례 소득: 외벌이 1.3억, 맞벌이(부부 모두 소득) 2억
    const nbHasEarnerSplit = isNewborn && coupleIncome.applicantIncome !== null && coupleIncome.spouseIncome !== null;
    let nbIncomeLimit = nbHasEarnerSplit && !(coupleIncome.applicantIncome > 0 && coupleIncome.spouseIncome > 0) ? 13000 : 20000;
    let nbIncomeOk = income <= nbIncomeLimit;
    let nbAssetOk  = asset <= 5.11;
    let nbPriceOk  = price <= 9;
    let newbornOk  = isNewborn && nbHouseOk && nbIncomeOk && nbAssetOk && nbPriceOk;

    // 신생아 특례 한도
    const nbLtvRate = getFundLtvRate(region, house, 'newborn');
    let nbLtvLimit = price * nbLtvRate;
    let nbMaxLimit = 4.0;
    let nbRate = isNewborn ? getNewbornRate(income) : null;
    const nbDefaultRate = nbRate ? nbRate.rate : getNewbornRate(income, 30).rate;
    let nbDtiLimit = getNewbornDtiLoanLimitEok(income, otherLoanInterest, nbDefaultRate, 30, 'annuity');
    let nbFinalLimit = Math.min(nbLtvLimit, nbMaxLimit, Number.isFinite(nbDtiLimit) ? nbDtiLimit : Infinity);

    // 디딤돌 자격 (신생아도 디딤돌 조건 동시 체크)
    let dHouseOk = house === '무주택' || house === '생애최초';
    let dAssetOk = asset <= 5.11;
    let dIncomeLimit = 6000;
    if (house === '생애최초' || children === '2명이상' || isNewborn) dIncomeLimit = 7000;
    if (household === '신혼') dIncomeLimit = 8500;
    let dIncomeOk = income <= dIncomeLimit || passesIndividualIncome(6000);
    let dIncomePassedByIndividual = income > dIncomeLimit && passesIndividualIncome(6000);
    let dPriceLimit = 5;
    if (household === '신혼' || children === '2명이상' || isNewborn) dPriceLimit = 6;
    let dPriceOk  = price <= dPriceLimit;
    let didimdolOk = dHouseOk && dAssetOk && dIncomeOk && dPriceOk;

    // 디딤돌 한도
    let dMaxLimit = 2.0;
    if (household === '신혼' || children === '2명이상' || isNewborn) dMaxLimit = 3.2;
    else if (house === '생애최초') dMaxLimit = 2.4;
    const dLtvRate = getFundLtvRate(region, house, 'didimdol');
    let dLtvLimit = price * dLtvRate;
    let dDtiLimit = getDidimdolDtiLoanLimitEok(income, otherLoanInterest, getDidimdolBaseRate(income, household, 30), 30, 'annuity');
    let dFinalLimit = Math.min(dLtvLimit, dMaxLimit, Number.isFinite(dDtiLimit) ? dDtiLimit : Infinity);
    let dDisplayLimit = getRoomDeductionState('didimdol', dFinalLimit, income, price, house, region, null, true, household).finalLimit;

    // 보금자리론 자격
    let bHouseOk = house !== '1주택이상';
    let bIncomeLimit = 7000;
    if (household === '신혼') bIncomeLimit = 8500;
    if (children === '1명') bIncomeLimit = Math.max(bIncomeLimit, 9000);
    if (children === '2명이상') bIncomeLimit = 10000;
    let bIncomeOk = income <= bIncomeLimit || passesIndividualIncome(7000);
    let bIncomePassedByIndividual = income > bIncomeLimit && passesIndividualIncome(7000);
    let bPriceOk = price <= 6;
    let bogeumjariOk = bHouseOk && bIncomeOk && bPriceOk;

    // 보금자리론 한도
    let bMaxLimit = 3.6;
    if (house === '생애최초') bMaxLimit = 4.2;
    else if (children === '2명이상' || isNewborn) bMaxLimit = 4.0;
    const bLtvRate = getFundLtvRate(region, house, 'bogeumjari');
    let bLtvLimit = price * bLtvRate;
    const bDefaultRate = getBogeumBaseRate(30) + getBogeumRegulationSurcharge(region);
    let bDtiLimit = getBogeumDtiLoanLimitEok(income, price, region, house, otherLoanInterest, bDefaultRate, 30, 'annuity');
    let bFinalLimit = Math.min(bLtvLimit, bMaxLimit, Number.isFinite(bDtiLimit) ? bDtiLimit : Infinity);

    if (serverCalc?.ok && serverCalc.legacy && serverCalc.eligibility) {
      const legacy = serverCalc.legacy;
      const eligibility = serverCalc.eligibility;
      newbornOk = Boolean(eligibility.newbornOk);
      didimdolOk = Boolean(eligibility.didimdolOk);
      bogeumjariOk = Boolean(eligibility.bogeumjariOk);
      nbHouseOk = Boolean(eligibility.nbHouseOk);
      nbIncomeOk = Boolean(eligibility.nbIncomeOk);
      nbIncomeLimit = readServerNumber(eligibility.nbIncomeLimit, nbIncomeLimit);
      nbAssetOk = Boolean(eligibility.nbAssetOk);
      nbPriceOk = Boolean(eligibility.nbPriceOk);
      dHouseOk = Boolean(eligibility.dHouseOk);
      dAssetOk = Boolean(eligibility.dAssetOk);
      dIncomeOk = Boolean(eligibility.dIncomeOk);
      dIncomePassedByIndividual = Boolean(eligibility.dIncomePassedByIndividual);
      dPriceOk = Boolean(eligibility.dPriceOk);
      dIncomeLimit = readServerNumber(eligibility.dIncomeLimit, dIncomeLimit);
      dPriceLimit = readServerNumber(eligibility.dPriceLimit, dPriceLimit);
      bHouseOk = Boolean(eligibility.bHouseOk);
      bIncomeOk = Boolean(eligibility.bIncomeOk);
      bIncomePassedByIndividual = Boolean(eligibility.bIncomePassedByIndividual);
      bPriceOk = Boolean(eligibility.bPriceOk);
      bIncomeLimit = readServerNumber(eligibility.bIncomeLimit, bIncomeLimit);
      nbRate = legacy.nbRate || nbRate;
      nbLtvLimit = readServerNumber(legacy.nbLtvLimit, nbLtvLimit);
      nbMaxLimit = readServerNumber(legacy.nbMaxLimit, nbMaxLimit);
      nbFinalLimit = readServerNumber(legacy.nbFinalLimit, nbFinalLimit);
      nbDtiLimit = readServerNumber(legacy.nbDtiLimit, nbDtiLimit);
      dLtvLimit = readServerNumber(legacy.dLtvLimit, dLtvLimit);
      dMaxLimit = readServerNumber(legacy.dMaxLimit, dMaxLimit);
      dFinalLimit = readServerNumber(legacy.dFinalLimit, dFinalLimit);
      dDtiLimit = readServerNumber(legacy.dDtiLimit, dDtiLimit);
      dDisplayLimit = serverCalc.products?.didimdol?.displayLimit ?? getRoomDeductionState('didimdol', dFinalLimit, income, price, house, region, null, true, household).finalLimit;
      bLtvLimit = readServerNumber(legacy.bLtvLimit, bLtvLimit);
      bMaxLimit = readServerNumber(legacy.bMaxLimit, bMaxLimit);
      bFinalLimit = readServerNumber(legacy.bFinalLimit, bFinalLimit);
      bDtiLimit = readServerNumber(legacy.bDtiLimit, bDtiLimit);
    }

    lastNbIncomeLimit = nbIncomeLimit;
    const dIncomePassText = dIncomePassedByIndividual
      ? `부부 중 1인 연소득 ${Math.min(coupleIncome.applicantIncome, coupleIncome.spouseIncome).toLocaleString()}만 ≤ 6,000만`
      : `부부합산 소득 ${income.toLocaleString()}만 ≤ ${dIncomeLimit.toLocaleString()}만`;
    const bIncomePassText = bIncomePassedByIndividual
      ? `부부 중 1인 연소득 ${Math.min(coupleIncome.applicantIncome, coupleIncome.spouseIncome).toLocaleString()}만 ≤ 7,000만`
      : `부부합산 소득 ${income.toLocaleString()}만 ≤ ${bIncomeLimit.toLocaleString()}만`;

    let html = '';

    // ══ 케이스 N: 신생아 ══
    if (isNewborn) {
      if (newbornOk || didimdolOk || bogeumjariOk) {
        html = buildNewbornHtml({
          newbornOk, didimdolOk, bogeumjariOk,
          income, price, asset, household, house, children, region, otherLoanInterest,
          nbRate, nbLtvLimit, nbMaxLimit, nbFinalLimit, nbDtiLimit,
          nbHouseOk, nbIncomeOk, nbAssetOk, nbPriceOk,
          dLtvLimit, dMaxLimit, dFinalLimit, dDtiLimit, dIncomeLimit, dPriceLimit,
          bLtvLimit, bMaxLimit, bFinalLimit, bIncomeLimit, bDtiLimit
        });
      } else {
        html = buildNewbornFailHtml(income, asset, price, house, nbHouseOk, nbIncomeOk, nbAssetOk, nbPriceOk, false,
          dHouseOk, dAssetOk, dIncomeOk, dPriceOk, dIncomeLimit, dPriceLimit,
          bHouseOk, bIncomeOk, bPriceOk, bIncomeLimit);
      }

    // ══ 케이스 A: 둘 다 해당 ══
    } else if (didimdolOk && bogeumjariOk) {
      html = `
        <!-- 상단 안내 -->
        <div class="result-header-area">
          <div class="result-badge-wrap">
            <div class="result-icon blue">${icon('sparkle', 28)}</div>
            <div>
              <div class="result-eligibility-badges"><span class="result-eligibility-badge blue">디딤돌 대출</span><span class="result-eligibility-badge green">보금자리론</span></div>
              <div class="result-title">비교해 보세요</div>
            </div>
          </div>
        </div>

        <!-- 탭 -->
        <div class="result-tabs" id="tabs2-wrap" data-active-product="didimdol" style="--tabs-count:2;--active-index:0">
          <span class="result-tabs-indicator" aria-hidden="true"></span>
          <button class="result-tab is-active" data-tab="didimdol" onclick="switchTab('didimdol')">
            <span class="result-tab-badge">금리 최저</span>
            <span class="result-tab-name">디딤돌 대출</span>
          </button>
          <button class="result-tab" data-tab="bogeumjari" onclick="switchTab('bogeumjari')">
            <span class="result-tab-badge">한도 우위</span>
            <span class="result-tab-name">보금자리론</span>
          </button>
        </div>

        <!-- 디딤돌 패널 -->
        <div class="tab-pane active" id="pane-didimdol">
          <div class="didimdol-hero"><div class="didimdol-hero-badge">✨ 디딤돌 핵심 혜택</div><div class="didimdol-hero-text">시중 주담대보다 낮은 정책 금리예요</div><div class="didimdol-hero-sub">정부 지원 정책 상품으로 시중 주담대보다 훨씬 낮은 금리를 받을 수 있습니다.</div>${productHeroMetricsHtml(getDidimdolRateLabel(household, house), `<span class="room-sync-didimdol">${formatLimit(dDisplayLimit)}</span>`)}</div>
          <div class="result-spacer-sm"></div>
          ${limitCardHtml('blue', dLtvLimit, dMaxLimit, dFinalLimit, price, household, house, children, region, income, dDtiLimit, otherLoanInterest)}
          <div class="result-spacer"></div>
          <div class="group-label">충족 조건</div>
          <div class="result-group">
            <div class="tags">
                <span class="tag pass">✓ 주택상황 (${house})</span>
                <span class="tag pass">✓ 순자산 ${asset}억 ≤ 5.11억</span>
                <span class="tag pass">✓ ${dIncomePassText}</span>
                <span class="tag pass">✓ 주택가격 ${price}억 ≤ ${dPriceLimit}억</span>
            </div>
          </div>
        </div>


        <!-- 보금자리론 패널 -->
        <div class="tab-pane" id="pane-bogeumjari">
          <div class="bogeumjari-hero">
  <div class="bogeumjari-hero-badge">✨ 보금자리론 핵심 혜택</div>
  <div class="bogeumjari-hero-text">DSR 규제는 적용 제외예요</div>
  <div class="bogeumjari-hero-sub">장기 고정금리로 비교적 안정적으로 이용할 수 있습니다.<br>다만 소득·기타부채 기준 DTI는 한도 계산에 반영됩니다.</div>
  ${productHeroMetricsHtml(getBogeumRateLabel(), `<span data-bogeum-info-limit>${formatLimit(bFinalLimit)}</span>`)}
</div>
          <div class="result-spacer-sm"></div>
          ${limitCardHtml('green', bLtvLimit, bMaxLimit, bFinalLimit, price, household, house, children, region, income, bDtiLimit, otherLoanInterest)}
          <div class="result-spacer"></div>
          <div class="group-label">충족 조건</div>
          <div class="result-group">
            <div class="tags">
                <span class="tag pass">✓ 주택상황 (${house})</span>
                <span class="tag pass">✓ 주택가격 ${price}억 ≤ 6억</span>
                <span class="tag pass">✓ ${bIncomePassText}</span>
            </div>
          </div>
        </div>

        <div class="result-spacer"></div>
        <div class="group-label">상환방식</div>
        ${repayHtml('bogeumjari')}

        <!-- 공통 하단 -->
        <div class="result-spacer"></div>
        ${faqHtml()}
        <div class="result-spacer"></div>
        ${noticeHtml()}
        <div class="result-spacer"></div>
        <div class="result-spacer-sm"></div>
        <button class="btn-restart" onclick="confirmRestart()">${icon('rotateCcw', 16)} 처음부터 다시하기</button>`;

    // ══ 케이스 B: 디딤돌만 해당 ══
    } else if (didimdolOk) {
      html = `
        <div class="result-header-area">
          <div class="result-badge-wrap">
            <div class="result-icon blue">${icon('home', 28)}</div>
            <div>
              <div class="result-option-label blue">BEST OPTION</div>
              <div class="result-title">디딤돌 대출</div>
            </div>
          </div>
        </div>
        <div class="didimdol-hero"><div class="didimdol-hero-badge">✨ 디딤돌 핵심 혜택</div><div class="didimdol-hero-text">시중 주담대보다 낮은 정책 금리예요</div><div class="didimdol-hero-sub">정부 지원 정책 상품으로 시중 주담대보다 훨씬 낮은 금리를 받을 수 있습니다.</div>${productHeroMetricsHtml(getDidimdolRateLabel(household, house), `<span class="room-sync-didimdol">${formatLimit(dDisplayLimit)}</span>`)}</div>
        <div class="result-spacer-sm"></div>
        ${limitCardHtml('blue', dLtvLimit, dMaxLimit, dFinalLimit, price, household, house, children, region, income, dDtiLimit, otherLoanInterest)}
        <div class="result-spacer"></div>
        <div class="group-label">충족 조건</div>
        <div class="result-group">
          <div class="tags">
              <span class="tag pass">✓ 주택상황 (${house})</span>
              <span class="tag pass">✓ 순자산 ${asset}억 ≤ 5.11억</span>
              <span class="tag pass">✓ ${dIncomePassText}</span>
              <span class="tag pass">✓ 주택가격 ${price}억 ≤ ${dPriceLimit}억</span>
          </div>
        </div>
        <div class="result-spacer"></div>
        <div class="group-label">상환방식</div>
        ${repayHtml('didimdol')}
        <div class="result-spacer"></div>
        ${faqHtml()}
        <div class="result-spacer"></div>
        ${noticeHtml()}
        <div class="result-spacer"></div>
        <div class="result-spacer-sm"></div>
        <button class="btn-restart" onclick="confirmRestart()">${icon('rotateCcw', 16)} 처음부터 다시하기</button>`;

    // ══ 케이스 C: 보금자리론만 해당 ══
    } else if (bogeumjariOk) {
      const failD = buildFailD(dHouseOk, dAssetOk, dIncomeOk, dPriceOk, asset, income, dIncomeLimit, price, dPriceLimit, house);
      html = `
        <div class="result-header-area">
          <div class="result-badge-wrap">
            <div class="result-icon green">${icon('home', 28)}</div>
            <div>
              <div class="result-option-label green">RECOMMENDED</div>
              <div class="result-title">보금자리론</div>
            </div>
          </div>
        </div>
        <div class="bogeumjari-hero">
  <div class="bogeumjari-hero-badge">✨ 보금자리론 핵심 혜택</div>
  <div class="bogeumjari-hero-text">DSR 규제는 적용 제외예요</div>
  <div class="bogeumjari-hero-sub">장기 고정금리로 비교적 안정적으로 이용할 수 있습니다.<br>다만 소득·기타부채 기준 DTI는 한도 계산에 반영됩니다.</div>
  ${productHeroMetricsHtml(getBogeumRateLabel(), `<span data-bogeum-info-limit>${formatLimit(bFinalLimit)}</span>`)}
</div>
        <div class="result-spacer-sm"></div>
        ${limitCardHtml('green', bLtvLimit, bMaxLimit, bFinalLimit, price, household, house, children, region, income, bDtiLimit, otherLoanInterest)}
        <div class="result-spacer"></div>
        <div class="group-label">자격 검토</div>
        <div class="result-group">
          <div class="tag-section-label">디딤돌 미해당 사유</div>
          <div class="tags">${failD.map(r=>`<span class="tag fail">✗ ${r}</span>`).join('')}</div>
          <div style="height:10px"></div>
          <div class="tag-section-label">보금자리론 충족 조건</div>
          <div class="tags">
            <span class="tag pass">✓ 주택상황 (${house})</span>
            <span class="tag pass">✓ 주택가격 ${price}억 ≤ 6억</span>
            <span class="tag pass">✓ ${bIncomePassText}</span>
          </div>
        </div>
        <div class="result-spacer"></div>
        <div class="group-label">상환방식</div>
        ${repayHtml('bogeumjari')}
        <div class="result-spacer"></div>
        ${faqHtml()}
        <div class="result-spacer"></div>
        ${noticeHtml()}
        <div class="result-spacer"></div>
        <div class="result-spacer-sm"></div>
        <button class="btn-restart" onclick="confirmRestart()">${icon('rotateCcw', 16)} 처음부터 다시하기</button>`;

    // ══ 케이스 D: 해당 없음 ══
    } else {
      const failD = buildFailD(dHouseOk, dAssetOk, dIncomeOk, dPriceOk, asset, income, dIncomeLimit, price, dPriceLimit, house);
      const failB = [];
      if (!bHouseOk)  failB.push(`주택상황 (${house}): 1주택 이상은 받을 수 없어요`);
      if (!bIncomeOk) failB.push(`소득 ${income.toLocaleString()}만 > ${bIncomeLimit.toLocaleString()}만`);
      if (!bPriceOk)  failB.push(`주택가격 ${price}억 > 6억`);
      html = `
        <div class="result-header-area">
          <div class="result-badge-wrap">
            <div class="result-icon grey">${icon('landmark', 28)}</div>
            <div>
              <div class="result-option-label grey">ALTERNATIVE</div>
              <div class="result-title">시중은행</div>
            </div>
          </div>
        </div>
        <div class="result-tagline grey-border">입력하신 조건은 주택기금 대출 요건을 충족하지 않습니다. 시중은행을 알아봐주세요.</div>
        <div class="result-spacer"></div>
        <div class="group-label">자격 검토</div>
        <div class="result-group">
          ${isNewborn ? `
          <div class="tag-section">
            <div class="tag-section-label">신생아 특례 미해당 사유</div>
            <div class="tags">${buildNewbornFailHtml(income, asset, price, house, nbHouseOk, nbIncomeOk, nbAssetOk, nbPriceOk, true)}</div>
          </div>` : ''}
          <div class="tag-section">
            <div class="tag-section-label">디딤돌 미해당 사유</div>
            <div class="tags">${failD.map(r=>`<span class="tag fail">✗ ${r}</span>`).join('')}</div>
          </div>
          <div class="tag-section">
            <div class="tag-section-label">보금자리론 미해당 사유</div>
            <div class="tags">${failB.map(r=>`<span class="tag fail">✗ ${r}</span>`).join('')}</div>
          </div>
        </div>
        <div class="result-spacer"></div>
        ${faqHtml()}
        <div class="result-spacer"></div>
        ${noticeHtml()}
        <div class="result-spacer"></div>
        <div class="result-spacer-sm"></div>
        <button class="btn-restart" onclick="confirmRestart()">${icon('rotateCcw', 16)} 처음부터 다시하기</button>`;
    }

    const resultContent = document.getElementById('resultContent');
    resultContent.innerHTML = fundResultSummaryHtml() + html;
    mountResultTaxSummaries(resultContent);
    const incomeProfile = serverCalc?.incomeProfile || buildLocalIncomeProfile();
    latestIncomeProfile = incomeProfile;
    const incomeTrigger = incomeProfileTriggerHtml(incomeProfile);
    if (incomeTrigger) {
      const limitCards = Array.from(resultContent.querySelectorAll('.limit-detail-card'));
      if (limitCards.length) {
        limitCards.forEach(card => card.insertAdjacentHTML('beforeend', incomeTrigger));
      } else {
        const firstGroup = resultContent.querySelector('.result-group');
        if (firstGroup) firstGroup.insertAdjacentHTML('afterend', incomeTrigger);
      }
    }
    const hasFundResult = newbornOk || didimdolOk || bogeumjariOk;
    if (hasFundResult) mountResultFloatingSummary();
    else document.getElementById('resultFloatingSummary')?.remove();

    // ── 단지 추천 CTA (자격 통과 상품이 1개 이상일 때만) ──
    try {
      const eligible = [];
      if (newbornOk) eligible.push({ eok: getRoomDeductionState('newborn', nbFinalLimit, income, price, house, region, null, true, household).finalLimit, rate: nbDefaultRate });
      if (didimdolOk) eligible.push({ eok: dDisplayLimit, rate: getDidimdolBaseRate(income, household, 30) });
      if (bogeumjariOk) eligible.push({ eok: bFinalLimit, rate: bDefaultRate });
      const best = eligible.reduce((acc, e) => (e.eok > (acc ? acc.eok : -1) ? e : acc), null);
      const maxEok = best ? Math.max(0, best.eok) : 0;
      if (maxEok > 0 && typeof buildDashboardMapCtaHtml === 'function') {
        const targetPrice = Math.max(0, Number(price) || 0);
        const ctaHtml = buildDashboardMapCtaHtml({
          targetPrice,
        });
        if (ctaHtml) {
          const tmp = document.createElement('div');
          tmp.innerHTML = ctaHtml;
          const node = tmp.firstElementChild;
          const productPanes = Array.from(resultContent.querySelectorAll('.tab-pane, .tab-pane3'));
          const insertTargets = productPanes.length
            ? productPanes.map(pane => pane.querySelector('.rate-calc-section')).filter(Boolean)
            : [resultContent.querySelector('.rate-calc-section')].filter(Boolean);
          if (node && insertTargets.length) {
            insertTargets.forEach((target, index) => {
              const item = index === 0 ? node : node.cloneNode(true);
              target.insertAdjacentElement('afterend', item);
            });
          } else if (node) {
            const restartBtn = resultContent.querySelector('.btn-restart');
            if (restartBtn && restartBtn.parentNode) restartBtn.parentNode.insertBefore(node, restartBtn);
            else resultContent.appendChild(node);
          }
        }
      }
    } catch (e) { /* CTA 실패는 결과 표시에 영향 없음 */ }

    // ── 월세 vs 매수 비교 진입 (정책대출 결과가 있을 때) ──
    if (hasFundResult && typeof buildRentVsBuyEntryHtml === 'function') {
      if (typeof buildSaveResultButtonHtml === 'function') {
        resultContent.querySelector('.btn-restart')?.insertAdjacentHTML('beforebegin', buildSaveResultButtonHtml('saveCurrentFundResult'));
      }
      const anchors = Array.from(resultContent.querySelectorAll('.map-result-cta'));
      if (anchors.length) anchors.forEach(anchor => anchor.insertAdjacentHTML('afterend', buildRentVsBuyEntryHtml()));
      else resultContent.querySelector('.btn-restart')?.insertAdjacentHTML('beforebegin', buildRentVsBuyEntryHtml());
    }

    try { enhanceResultLayout(resultContent); } catch (e) { console.warn('[result] summary layout skipped:', e); }

    resetResultScroll();
    resultContent.querySelectorAll('[data-motion-target]').forEach(function(el) {
      const target = Number(el.dataset.motionTarget || 0);
      const formatter = el.hasAttribute('data-room-final-amount') ? formatLimitWon : formatWon;
      setAnimatedAmount(el, target, formatter);
    });

    // 초기 우대금리 반영 (선택된 카드 기반 rate-summary 초기화)
    setTimeout(function() {
      document.querySelectorAll('.rate-calc-section[data-uid]').forEach(function(sec) {
        recalcRate(sec.dataset.uid);
      });
      setTimeout(function() {
        document.querySelectorAll('.rate-calc-section[data-uid]').forEach(function(sec) {
          renderSchedule(sec.dataset.uid);
        });
      }, 60);
    }, 0);

    // 대출 비율 바 초기 애니메이션
    requestAnimationFrame(() => {
      resultContent.querySelectorAll('[data-loan-bar-uid]').forEach(function(wrap) {
        animateLoanBar(wrap.dataset.loanBarUid, Number(wrap.dataset.loanBarLoan), Number(wrap.dataset.loanBarPrice));
      });
      updateResultFloatingSummary();
    });

    // 결과 카드 순차 페이드인
    requestAnimationFrame(() => {
      const children = document.getElementById('resultContent')?.children;
      if (!children) return;
      Array.from(children).forEach((el, i) => {
        if (el.classList.contains('result-floating-summary')) return;
        el.style.opacity = '0';
        el.style.animation = `cardFadeUp 0.32s cubic-bezier(0.4,0,0.2,1) ${i * 0.04}s forwards`;
      });
    });
    if (pendingFundEditFeedback) {
      pendingFundEditFeedback = false;
      setTimeout(showFundEditFeedback, 260);
    }
    persistLatestCalculation('fund', collectFundCalculation());
  }

  function switchTab(tab) {
    const panes = document.querySelectorAll('.tab-pane');
    const tabsWrap = document.getElementById('tabs2-wrap');
    const tabs  = tabsWrap ? tabsWrap.querySelectorAll('.result-tab') : document.querySelectorAll('.result-tab');
    panes.forEach(p => p.classList.remove('active'));
    tabs.forEach(t  => t.classList.remove('is-active'));

    if (tab === 'didimdol') {
      document.getElementById('pane-didimdol').classList.add('active');
      if (tabs[0]) tabs[0].classList.add('is-active');
      if (tabsWrap) {
        tabsWrap.style.setProperty('--active-index', '0');
        tabsWrap.dataset.activeProduct = 'didimdol';
      }
    } else {
      document.getElementById('pane-bogeumjari').classList.add('active');
      if (tabs[1]) tabs[1].classList.add('is-active');
      if (tabsWrap) {
        tabsWrap.style.setProperty('--active-index', '1');
        tabsWrap.dataset.activeProduct = 'bogeumjari';
      }
    }
    updateResultTaxSummaries();
    updateResultFloatingSummary();
  }

  function switchTab3(tab) {
    var tabsWrap = document.getElementById('tabs3-wrap');
    document.querySelectorAll('.tab-pane3').forEach(function(p) { p.classList.remove('active'); });
    document.querySelectorAll('#tabs3-wrap .result-tab').forEach(function(t) {
      t.classList.remove('is-active');
    });
    var pane = document.getElementById('pane3-' + tab);
    if (pane) pane.classList.add('active');
    document.querySelectorAll('#tabs3-wrap .result-tab').forEach(function(t, index) {
      if (t.dataset.tab === tab) {
        t.classList.add('is-active');
        if (tabsWrap) {
          tabsWrap.style.setProperty('--active-index', String(index));
          tabsWrap.dataset.activeProduct = tab;
        }
      }
    });
    updateResultTaxSummaries();
    updateResultFloatingSummary();
  }

    function buildFailD(dHouseOk, dAssetOk, dIncomeOk, dPriceOk, asset, income, dIncomeLimit, price, dPriceLimit, house) {
    const r = [];
    if (!dHouseOk) r.push(`주택상황 (${house}): 무주택·생애최초만 받을 수 있어요`);
    if (!dAssetOk) r.push(`순자산 ${asset}억 > 5.11억`);
    if (!dIncomeOk) r.push(`소득 ${income.toLocaleString()}만 > ${dIncomeLimit.toLocaleString()}만`);
    if (!dPriceOk)  r.push(`주택가격 ${price}억 > ${dPriceLimit}억`);
    return r;
  }

  // ── 상환방식 HTML ──
  function repayHtml(type) {
    const isBogeumjari = type === 'bogeumjari';
    const tenure = isBogeumjari
      ? '10년, 15년, 20년, 30년, 40년, 50년'
        + '<div style="color:var(--label3);font-size:11px;margin-top:4px;line-height:1.6">'
        + '· 만기 <strong style="color:var(--label2)">40년</strong>: 만 40세 미만 또는 만 50세 미만 신혼가구<br>'
        + '· 만기 <strong style="color:var(--label2)">50년</strong>: 만 35세 미만 또는 만 40세 미만 신혼가구</div>'
      : '10년, 15년, 20년, 30년'
        + '<div style="color:var(--label3);font-size:11px;margin-top:4px;line-height:1.6">'
        + '· 체증식: 채무자가 접수일 현재 <strong style="color:var(--label2)">만 40세 미만 근로자</strong>이고 <strong style="color:var(--label2)">고정금리</strong>를 선택한 경우에만 허용</div>';
    const teungjeungNote = isBogeumjari
      ? '체증식은 만 40세 미만 채무자 및 공사가 사전심사한 경우에만 허용되며, 대출만기 50년 적용 불가'
      : '채무자가 접수일 현재 만 40세 미만 근로자이고 고정금리를 선택한 경우에만 허용';
    return `
      <details class="repay-guide-dropdown">
        <summary>
          <span class="repay-guide-dropdown-title">상환 방식 설명</span>
          <span class="repay-guide-dropdown-meta">3가지 방식 <span class="repay-guide-dropdown-chevron">${icon('chevronDown', 16)}</span></span>
        </summary>
        <div class="repay-guide-dropdown-content">
          <div class="repay-item">
            <div class="repay-name">원리금균등분할상환</div>
            <div class="repay-desc">매달 내는 돈(원금+이자)이 같아서 가계 계획 세우기 좋아요.</div>
          </div>
          <div class="repay-item">
            <div class="repay-name">원금균등분할상환 <span style="font-weight:400;font-size:11px;color:var(--label3)">체감식</span></div>
            <div class="repay-desc">매월 같은 원금을 갚고 이자는 점점 줄어요. 초반 부담은 크지만 총 이자가 가장 적어요.</div>
          </div>
          <div class="repay-item">
            <div class="repay-name">체증식 분할상환</div>
            <div class="repay-desc">초반엔 적게 내고 시간이 갈수록 상환액이 늘어요. ${teungjeungNote}.</div>
          </div>
        <div class="repay-tenure">
          <span class="repay-tenure-label">대출 만기</span>
          <span class="repay-tenure-val">${tenure}</span>
        </div>
        </div>
      </details>`;
  }

  // ── 신생아 특례 FAQ HTML ──
  function newbornFaqHtml() {
    const faqs = [
      {
        q: '최대 얼마까지 빌릴 수 있나요?',
        a: '최대 4억 원 이내입니다. (단, 2025년 6월 27일 이전 계약 건은 기존처럼 5억 원까지 가능합니다.)<br><br>LTV(주택담보대출비율)는 기본 70%이며, 생애최초 주택구입자도 70%가 적용됩니다. 수도권·규제지역에서도 70%가 적용되고, 비수도권 생애최초는 80%까지 가능합니다.<br><br>LTV 계산은 생애최초와 규제지역을 반영해 자동 계산되며, 보다 자세한 사항은 기금e든든에서 확인이 필요합니다.'
      },
      {
        q: '소득과 자산 기준은 어떻게 되나요?',
        a: '부부합산 연 소득 1.3억 원 이하(맞벌이 가구는 2억 원 이하)여야 하며, 합산 순자산 가액은 5.11억 원 이하(2026년 기준)여야 합니다.'
      },
      {
        q: '금리는 어떻게 적용되나요?',
        a: '소득 수준에 따라 <strong>연 1.8% ~ 4.5%</strong>의 특례 금리가 적용됩니다. 특례금리는 기본 5년 적용되며, 추가 출산 시 1명당 5년 연장(최장 15년)됩니다.'
      },
      {
        q: '어떤 집을 살 때 대출이 가능한가요?',
        a: '담보주택의 평가액이 9억 원 이하이고, 주거 전용면적이 85㎡ 이하(읍·면 지역은 100㎡ 이하)인 주택입니다.'
      },
      {
        q: '기존 대출을 이 상품으로 바꿀 수 있나요? (대환)',
        a: '네, 1주택자인 경우 기존 주택담보대출 상환 목적으로 신청이 가능합니다. 단, 대출 신청 시점에 다른 자격 요건(소득, 자녀 출산 등)을 모두 충족해야 합니다.'
      },
      {
        q: '신청은 언제, 어디서 하나요?',
        a: '소유권 이전 등기 전이나 등기 접수일로부터 3개월 이내에 신청해야 합니다. 온라인은 <strong>기금e든든 홈페이지</strong>, 오프라인은 수탁은행(우리, 국민, 농협, 신한, 하나)에서 가능합니다.'
      },
      {
        q: '중도상환수수료가 있나요?',
        a: '대출 실행 후 3년 이내 상환 시 경과 일수에 따라 최대 <strong>0.6%</strong>의 수수료가 발생합니다. 다만 <strong>2026년 12월 31일까지</strong> 상환하는 원금은 수수료가 면제돼요.'
      }
    ];
    const items = faqs.map(function(f, i) {
      return '<div class="faq-item" id="nbfaq-' + i + '">'
        + '<button class="faq-q" onclick="toggleNbFaq(' + i + ')">'
        + '<span class="faq-q-text">' + f.q + '</span>'
        + '<span class="faq-chevron">' + icon('chevronDown', 14) + '</span>'
        + '</button>'
        + '<div class="faq-a"><div class="faq-a-text">' + f.a + '</div></div>'
        + '</div>';
    }).join('');
    return '<div class="group-label">자주 묻는 질문</div><div class="faq-section">' + items + '</div>';
  }

  function toggleNbFaq(idx) {
    const item = document.getElementById('nbfaq-' + idx);
    if (!item) return;
    const isOpen = item.classList.contains('open');
    document.querySelectorAll('.faq-item').forEach(function(el) { el.classList.remove('open'); });
    if (!isOpen) item.classList.add('open');
  }

  // ── FAQ HTML ──
  function faqHtml() {
    const faqs = [
      {
        q: '미혼 단독세대주도 신청할 수 있나요?',
        a: `네, 가능합니다! 다만 단독세대주는 조건이 조금 더 까다로워요.<br><br>
<strong>디딤돌</strong>은 담보 주택 평가액 3억 이하, 대출한도 최대 1.5억원(생애최초는 2억원), 전용면적 60㎡(수도권 외 읍·면 지역은 70㎡) 이하인 경우에만 신청 가능해요.<br><br>
<strong>보금자리론</strong>은 적격 조건을 충족하면 무주택 최대 3.6억, 생애최초는 최대 4.2억까지 받을 수 있어요.`
      },
      {
        q: '조기 상환 수수료가 있나요?',
        a: `네, 있어요. 대출 실행 후 <strong>3년 이내</strong>에 원금을 갚으면 경과 일수에 따라 <strong>최대 0.6%</strong>의 중도상환수수료가 부과돼요. 3년이 지난 뒤에는 수수료 없이 자유롭게 상환할 수 있어요.<br><br>디딤돌·신생아 특례 같은 주택도시기금 대출은 <strong>2026년 12월 31일까지</strong> 상환하는 원금에 대해 수수료가 면제돼요.`
      },
      {
        q: '계약 전에 정확한 대출 금액을 알 수 있나요?',
        a: `아쉽게도 계약 전에는 정확한 금액을 확인하기 어려워요. 최종 계약서를 기준으로 심사하기 때문에, 사전에 대출 가능 여부나 금액을 확정하기는 힘들어요.<br><br>
신청 전 <strong>기금e든든 홈페이지</strong> 또는 수탁은행에 사전 문의하시면 대략적인 가능 여부를 확인할 수 있어요.`
      },
      {
        q: '소득은 어떻게 증빙하나요?',
        a: `<strong>근로소득자</strong>는 일반적으로 상시소득으로 인정돼요. 단, 근로계약 기간이 1년 미만이면 상시소득에서 제외될 수 있어요.<br><br>
<strong>사업소득자</strong>는 소득 발생 시점부터 1년 이상 지속됐음을 증빙하면 상시소득으로 포괄 인정받을 수 있어요. 보험설계사, 시간강사, 기타 사업자 등도 동일하게 적용돼요.`
      },
      {
        q: '보금자리론으로 어떤 주택을 살 수 있나요?',
        a: `등기부등본 기준으로 <strong>실제 주거용</strong>으로 사용되는 아파트(주상복합 포함), 연립·다세대·단독주택만 가능해요.<br><br>
주거용 오피스텔, 근린생활시설, 숙박시설은 원칙적으로 불가하지만, 상가주택 등 복합용도 건물은 <strong>주택 면적이 절반 이상</strong>이면 대출받을 수 있어요.<br><br>
경매·가압류 등 법적 문제가 있는 집은 해당 문제가 해소(말소)된 이후에 신청할 수 있어요.`
      }
    ];

    const items = faqs.map((f, i) => `
      <div class="faq-item" id="faq-${i}">
        <button class="faq-q" onclick="toggleFaq(${i})">
          <span class="faq-q-text">${f.q}</span>
          <span class="faq-chevron">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="6 9 12 15 18 9"/>
            </svg>
          </span>
        </button>
        <div class="faq-a">
          <div class="faq-a-text">${f.a}</div>
        </div>
      </div>`).join('');

    return `
      <div class="group-label">자주 묻는 질문</div>
      <div class="faq-section">${items}</div>`;
  }

  function toggleFaq(idx) {
    const item = document.getElementById('faq-' + idx);
    if (!item) return;
    const isOpen = item.classList.contains('open');
    document.querySelectorAll('.faq-item').forEach(el => el.classList.remove('open'));
    if (!isOpen) item.classList.add('open');
  }

    function donateHtml() {
    return `
      <div class="donate-section">
        <div class="donate-main">서비스가 도움이 되셨나요?</div>
        <div class="donate-sub">커피 한 잔 후원해 주시면 서비스 운영에 큰 힘이 됩니다! ☕️</div>
        <a class="btn-donate" href="https://qr.kakaopay.com/Ej7mJd7EE" target="_blank" rel="noopener">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="#191919" xmlns="http://www.w3.org/2000/svg">
            <path d="M12 3C6.477 3 2 6.72 2 11.25c0 2.91 1.7 5.48 4.28 6.99L5.2 21.5l4.93-2.73c.6.1 1.23.16 1.87.16 5.523 0 10-3.72 10-8.25C22 6.72 17.523 3 12 3z"/>
          </svg>
          카카오페이로 후원하기
        </a>
      </div>`;
  }

  function confirmRestart() {
    const overlay = document.getElementById('restartConfirmOverlay');
    if (!overlay) return;
    overlay.style.display = 'flex';
    requestAnimationFrame(() => overlay.classList.add('open'));
  }

  function closeRestartConfirm() {
    const overlay = document.getElementById('restartConfirmOverlay');
    if (!overlay) return;
    overlay.classList.remove('open');
    setTimeout(() => { overlay.style.display = 'none'; }, 300);
  }

  function restartApp(options = {}) {
    const { showDashboardAfterReset = true } = options;
    Object.keys(purchaseCostQuotes).forEach(key => { purchaseCostQuotes[key] = null; });
    loanType = null;
    latestFundInputSnapshot = null;
    isFundEditMode = false;
    pendingFundEditFeedback = false;
    answers.household = null;
    answers.house = null;
    answers.children = null;
    answers.region = null;
    regionSelection = { province: '', city: '', detail: '', locationLabel: '', uncertain: false };
    answers.incomeType = 'salary';
    answers.businessPeriod = null;
    document.querySelectorAll('.option-card').forEach(c => c.classList.remove('selected'));
    document.querySelector('[data-group="incomeType"][data-val="salary"]')?.classList.add('selected');
    updateIncomeTypeUi();
    const provinceSelect = document.getElementById('regionProvinceSelect');
    const cityField = document.getElementById('regionCityField');
    const detailField = document.getElementById('regionDetailField');
    const regionResult = document.getElementById('regionAutoResult');
    if (provinceSelect) provinceSelect.value = '';
    if (cityField) cityField.hidden = true;
    if (detailField) detailField.hidden = true;
    if (regionResult) regionResult.hidden = true;
    ['income','applicantIncome','spouseIncome','price','asset','otherLoanPrincipal','otherLoanRate','otherLoanYears'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    updateIncomeHouseholdUi();
    var noneChk = document.getElementById('otherLoanNone');
    if (noneChk) { noneChk.checked = false; }
    var noneLabel = document.getElementById('otherLoanNoneLabel');
    if (noneLabel) noneLabel.classList.remove('is-checked');
    var wrap = document.getElementById('otherLoanInputWrap');
    if (wrap) {
      wrap.style.opacity = '';
      wrap.classList.remove('is-disabled');
    }
    var calc = document.getElementById('otherLoanCalcResult');
    if (calc) calc.style.display = 'none';
    ['incomeErr','priceErr','assetErr','otherLoanErr'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = '';
    });

    // 비교 상태 완전 초기화
    bankCompareSet.clear();
    bankAllProds = [];
    bankBangBanner = '';
    const bar = document.getElementById('compareBar');
    if (bar) { bar.style.transform = 'translateY(100%)'; bar.style.opacity = '0'; }
    const panel = document.getElementById('comparePanel');
    if (panel) { panel.classList.remove('open'); panel.style.display = 'none'; }
    const hint = document.getElementById('compareHint');
    if (hint) hint.classList.remove('visible');

    // 결과 슬라이드 초기화
    const resultSlide = document.querySelector('[data-slide="8"]');
    if (resultSlide) resultSlide.innerHTML = '<div id="resultContent"></div>';
    document.getElementById('resultFloatingSummary')?.remove();

    const allSlides = document.querySelectorAll('.slide');
    allSlides[current].classList.remove('active');
    current = 0;
    allSlides[0].classList.add('active');

    document.getElementById('bottomNav').style.display = 'flex';
    document.getElementById('progressWrap').style.display = 'block';
    setProgress(0);
    document.getElementById('btnBack').disabled = true;
    document.getElementById('btnNext').disabled = true;
    syncFundEditNav();
    if (showDashboardAfterReset) showDashboard();
  }

  // ── 비밀번호 & 게스트 모드 ──
  const CORRECT_PW = 'egenhusband^^';
  const PAY_CONTEXT = Object.freeze({
    RESULT: 'result',
    APT_ANALYSIS: 'apt-analysis',
  });
  const PAYWALL_RETURN_STATE_KEY = 'paywallReturnState';
  const PAYWALL_RETURN_STATE_TTL_MS = 4 * 60 * 60 * 1000;
  const PaywallController = {
    isGuestMode: false,
    context: PAY_CONTEXT.RESULT,
    closeTimer: null,
    openRaf: null,

    isUnlocked() {
      return localStorage.getItem('authVerified') === '1'
        || localStorage.getItem('paywallUnlocked') === '1';
    },

    setGuestMode(value) {
      this.isGuestMode = Boolean(value);
    },

    hasRenderedResult() {
      const resultContent = document.getElementById('resultContent');
      const bankResultArea = document.getElementById('bankResultArea');
      const fundResultReady = Boolean(resultContent && resultContent.innerHTML.trim() !== '');
      const bankResultReady = Boolean(bankResultArea && bankResultArea.innerHTML.trim() !== '');
      return fundResultReady || bankResultReady;
    },

    resetPasswordForm() {
      const pwInput = document.getElementById('pwInput');
      const submit = document.getElementById('btnPwSubmit');
      const err = document.getElementById('pwErr');
      if (pwInput) pwInput.value = '';
      if (submit) submit.disabled = true;
      if (err) err.textContent = '';
    },

    getReturnState() {
      try {
        const raw = sessionStorage.getItem(PAYWALL_RETURN_STATE_KEY);
        const state = raw ? JSON.parse(raw) : null;
        if (!state || Date.now() - Number(state.savedAt || 0) > PAYWALL_RETURN_STATE_TTL_MS) {
          sessionStorage.removeItem(PAYWALL_RETURN_STATE_KEY);
          return null;
        }
        return state;
      } catch (_) {
        return null;
      }
    },

    rememberReturnState() {
      const state = { context: this.context, savedAt: Date.now() };
      if (this.context === PAY_CONTEXT.APT_ANALYSIS) {
        state.apartment = typeof window.getDashboardAptPaywallSelection === 'function'
          ? window.getDashboardAptPaywallSelection()
          : null;
      } else {
        const hasBankResult = Boolean(document.getElementById('bankResultArea')?.innerHTML.trim());
        state.calculation = hasBankResult
          ? { calculatorType: 'bank', inputPayload: collectBankCalculation() }
          : { calculatorType: 'fund', inputPayload: getStoredFundInputSnapshot() || collectFundCalculation() };
      }
      try { sessionStorage.setItem(PAYWALL_RETURN_STATE_KEY, JSON.stringify(state)); } catch (_) {}
    },

    clearReturnState() {
      try { sessionStorage.removeItem(PAYWALL_RETURN_STATE_KEY); } catch (_) {}
    },

    open(context = PAY_CONTEXT.RESULT) {
      const saved = this.getReturnState();
      const hasCurrentAptSelection = typeof hasDashboardAptSelection === 'function' && hasDashboardAptSelection();
      const hasCurrentView = this.hasRenderedResult() || hasCurrentAptSelection;
      this.context = hasCurrentView ? (context || PAY_CONTEXT.RESULT) : (saved?.context || context || PAY_CONTEXT.RESULT);
      const overlay = document.getElementById('payOverlay');
      if (!overlay) return;
      if (this.closeTimer) {
        clearTimeout(this.closeTimer);
        this.closeTimer = null;
      }
      if (this.openRaf) {
        cancelAnimationFrame(this.openRaf);
        this.openRaf = null;
      }
      overlay.classList.remove('is-closing');
      overlay.classList.remove('open');
      this.resetPasswordForm();
      void overlay.offsetWidth;
      this.openRaf = requestAnimationFrame(() => {
        overlay.classList.add('open');
        this.openRaf = null;
      });
      if (typeof window.renderIcons === 'function') window.renderIcons(overlay);
    },

    close(preserveContext = false) {
      const overlay = document.getElementById('payOverlay');
      if (!overlay) return;
      if (this.closeTimer) {
        clearTimeout(this.closeTimer);
        this.closeTimer = null;
      }
      overlay.classList.remove('open');
      overlay.classList.add('is-closing');

      this.closeTimer = setTimeout(() => {
        this.closeTimer = null;
        overlay.classList.remove('is-closing');
        overlay.dispatchEvent(new CustomEvent('paywallclosed'));
        if (preserveContext) return;
        this.handleDismissedContext();
      }, 340);
    },

    handleDismissedContext() {
      if (this.context === PAY_CONTEXT.APT_ANALYSIS && typeof window.returnToDashboardAptResults === 'function') {
        window.returnToDashboardAptResults();
        return;
      }
      if (this.context === PAY_CONTEXT.RESULT && current === 9) {
        const bottomNav = document.getElementById('bottomNav');
        const progressWrap = document.getElementById('progressWrap');
        if (bottomNav) bottomNav.style.display = 'flex';
        if (progressWrap) progressWrap.style.display = 'block';
        navigateTo(8, 'back');
      }
    },

    openIfAllowed(context = PAY_CONTEXT.RESULT) {
      if (!this.isGuestMode && context !== PAY_CONTEXT.APT_ANALYSIS) return;
      this.open(context);
    },

    resumeAfterAuth(options = {}) {
      const saved = this.getReturnState();
      const shouldPreserveAptAnalysis = this.context === PAY_CONTEXT.APT_ANALYSIS
        && typeof hasDashboardAptSelection === 'function'
        && hasDashboardAptSelection();
      const shouldPreserveResult = !shouldPreserveAptAnalysis && this.hasRenderedResult();
      this.setGuestMode(false);
      localStorage.setItem('authVerified', '1');
      const pwScreen = document.getElementById('pwScreen');
      if (pwScreen) pwScreen.style.display = 'none';
      this.close(true);
      const pwErr = document.getElementById('pwErr');
      if (pwErr) pwErr.textContent = '';
      if (shouldPreserveResult) {
        showCalculator();
        resetResultScroll();
      } else if (shouldPreserveAptAnalysis && typeof revealDashboardAptAnalysisAfterAuth === 'function') {
        revealDashboardAptAnalysisAfterAuth();
      } else if (saved?.context === PAY_CONTEXT.APT_ANALYSIS
          && saved.apartment
          && typeof window.restoreDashboardAptPaywallSelection === 'function') {
        window.restoreDashboardAptPaywallSelection(saved.apartment);
      } else if (saved?.calculation?.inputPayload) {
        const calculation = saved.calculation;
        if (calculation.calculatorType === 'bank') restoreBankCalculation(calculation.inputPayload);
        else restoreFundCalculation(calculation.inputPayload);
      } else {
        startCalculatorFlow();
      }
      this.clearReturnState();
      if (typeof preloadMarketBundle === 'function') preloadMarketBundle().catch(() => {});
      if (!options.skipKakaoLinkPrompt && window.KakaoAuthBridge && typeof window.KakaoAuthBridge.openKakaoLinkSheet === 'function') {
        setTimeout(() => window.KakaoAuthBridge.openKakaoLinkSheet(), 520);
      }
    },

    submitPassword() {
      const val = document.getElementById('pwInput')?.value || '';
      if (val !== CORRECT_PW) {
        const pwErr = document.getElementById('pwErr');
        const pwInput = document.getElementById('pwInput');
        const submit = document.getElementById('btnPwSubmit');
        if (pwErr) {
          pwErr.textContent = '비밀번호가 올바르지 않아요.';
          pwErr.classList.remove('is-info');
        }
        if (pwInput) pwInput.value = '';
        if (submit) submit.disabled = true;
        return;
      }

      if (window.KakaoAuthBridge && typeof window.KakaoAuthBridge.rememberPasswordForLink === 'function') {
        window.KakaoAuthBridge.rememberPasswordForLink(val);
      }
      this.resumeAfterAuth();
    },
  };
  window.PAY_CONTEXT = PAY_CONTEXT;
  window.PaywallController = PaywallController;
  window.rememberPaywallReturnState = function() {
    PaywallController.rememberReturnState();
  };

  // 초기 진입 처리는 dashboard.js 로드 후 실행됨

  function hasRenderedResult() {
    return PaywallController.hasRenderedResult();
  }

  function submitPassword() {
    PaywallController.submitPassword();
  }

  function enterAsGuest() {
    PaywallController.setGuestMode(true);
    const pwScreen = document.getElementById('pwScreen');
    if (pwScreen) pwScreen.style.display = 'none';
    if (hasRenderedResult()) setTimeout(showPayPopup, 200);
    else {
      startCalculatorFlow();
      if (typeof preloadMarketBundle === 'function') preloadMarketBundle().catch(() => {});
    }
  }

  // ── 결제 팝업 ──
  function openPaySheet(context = 'result') {
    PaywallController.open(context);
  }

  function closePaySheet(preserveContext = false) {
    PaywallController.close(preserveContext);
  }

  function showPayPopup(context = 'result') {
    PaywallController.openIfAllowed(context);
  }

  function closePayAndShowPw() {
    openPaySheet(PaywallController.context);
  }

  // 기금대출 결과 진입 시 팝업 — goNext()에서 renderResult 호출 후 훅
  const _origRenderResult = renderResult;
  renderResult = function(income, price, asset, otherLoanInterest) {
    _origRenderResult(income, price, asset, otherLoanInterest);
    if (PaywallController.isGuestMode) setTimeout(showPayPopup, 400);
  };

  // 시중은행 조회 버튼 시 팝업 — searchBankLoans 래핑
  const _origSearchBankLoans = searchBankLoans;
  searchBankLoans = async function() {
    if (PaywallController.isGuestMode) { showPayPopup(); return; }
    return _origSearchBankLoans();
  };

  window.openPaySheet = openPaySheet;
  window.closePaySheet = closePaySheet;

  document.addEventListener('click', function(event) {
    if (!event.target.closest('.rate-dropdown-box')) {
      closeRateYearMenus();
    }
    if (!event.target.closest('.rate-pref-dropdown')) {
      document.querySelectorAll('.rate-pref-dropdown.open').forEach(box => {
        box.classList.remove('open');
        box.querySelector('.rate-pref-dropdown-trigger')?.setAttribute('aria-expanded', 'false');
      });
    }
  });

  document.addEventListener('keydown', function(event) {
    if (event.key === 'Escape') {
      closeRateYearMenus();
      document.querySelectorAll('.rate-pref-dropdown.open').forEach(box => box.classList.remove('open'));
    }
  });

  setProgress(0);
