(function definePortalV2() {
  'use strict';

  const paths = window.KsaPathResolver.create({ location: 'portal-root' });

  const regionImages = Object.freeze({
    incheon: 'common/images/portal-hero-island-harbor-wide.png',
    boryeong: 'common/images/portal-hero-island-v3.png',
    gunsan: 'common/images/portal-hero-island-harbor-wide.png',
    mokpo: 'common/images/portal-hero-mokpo-coastal-aerial.png',
    busan: 'common/images/portal-hero-pohang-international-v2.jpg',
    yeosu: 'common/images/portal-hero-seogwipo-gangjeong-color-v2.jpg',
    wando: 'common/images/portal-hero-hongdo-coastal.jpg',
    jeju: 'common/images/portal-hero-jeju-coastal-wide.png',
    tongyeong: 'common/images/portal-hero-island-harbor-wide.png',
    pohang: 'common/images/portal-hero-pohang-international-v2.jpg',
    donghae: 'common/images/portal-hero-pohang-international.jpg'
  });

  const weatherAreaFallbacks = Object.freeze({
    incheon: 'boryeong',
    busan: 'tongyeong'
  });
  const weatherStatusLabels = Object.freeze({
    success: '운항 정상',
    warning: '운항 주의',
    danger: '운항 통제'
  });
  const terminalWeatherConditions = Object.freeze([
    '맑음',
    '구름 조금',
    '구름 많음',
    '흐림',
    '흐리고 한때 비',
    '이슬비',
    '소나기',
    '안개',
    '연무',
    '황사',
    '눈'
  ]);
  const terminalTypeLabels = Object.freeze({
    coastal: '연안',
    international: '국제',
    ulleungDodong: '도동',
    ulleungSadong: '사동',
    ulleungJeodong: '저동',
    samcheonpo: '삼천포신항',
    seogwipo: '서귀포',
    jindo: '진도항',
    ttangkkeut: '땅끝항',
    expo: '엑스포',
    nokdong: '녹동신항',
    narodo: '나로도',
    geomundo: '거문도',
    yeongdoCruise: '영도 크루즈',
    heuksando: '흑산도항',
    hongdo: '홍도항',
    sokcho: '속초항',
    ocheon: '오천항'
  });
  const terminalTypeOrders = Object.freeze({
    pohang: ['coastal', 'international', 'ulleungDodong', 'ulleungSadong', 'ulleungJeodong'],
    tongyeong: ['coastal', 'international', 'samcheonpo'],
    jeju: ['coastal', 'international', 'seogwipo'],
    incheon: ['coastal', 'international'],
    wando: ['coastal', 'international', 'jindo', 'ttangkkeut'],
    yeosu: ['coastal', 'international', 'expo', 'nokdong', 'narodo', 'geomundo'],
    busan: ['coastal', 'international', 'yeongdoCruise'],
    mokpo: ['coastal', 'international', 'heuksando', 'hongdo'],
    donghae: ['coastal', 'international', 'sokcho'],
    boryeong: ['coastal', 'international', 'ocheon'],
    gunsan: ['coastal', 'international']
  });
  const coastProvinceCodes = Object.freeze({
    west: Object.freeze(['23', '34', '35', '36']),
    south: Object.freeze(['21', '26', '36', '38']),
    east: Object.freeze(['26', '32', '37']),
    jeju: Object.freeze(['39'])
  });
  const indexMapTerminalPositions = Object.freeze({
    incheon: { coastal: [33.1, 49.3], international: [34.1, 52.7] },
    boryeong: { coastal: [41.5, 65.6], ocheon: [42.4, 60.6] },
    gunsan: { coastal: [40, 52], international: [35.3, 53] },
    mokpo: { coastal: [57.6, 67.4], international: [57.9, 63.8], heuksando: [44.5, 67.4], hongdo: [30.2, 69] },
    wando: { coastal: [32, 60], international: [61, 43], jindo: [8, 60], ttangkkeut: [29, 60] },
    yeosu: { coastal: [42, 52], international: [72, 31], expo: [32, 36], nokdong: [50, 50], narodo: [68, 62], geomundo: [43, 75] },
    tongyeong: { coastal: [52.4, 59.2], international: [70, 38], samcheonpo: [30.7, 54.4] },
    busan: { coastal: [52.7, 64.3], international: [54.8, 63.4], yeongdoCruise: [61.9, 66.1] },
    pohang: { coastal: [42, 75], international: [47, 71], ulleungDodong: [78, 13], ulleungSadong: [77, 14], ulleungJeodong: [79, 12] },
    donghae: { coastal: [59.2, 40.6], international: [62.6, 42.7], sokcho: [36.5, 18.9] },
    jeju: { coastal: [40, 75], international: [47, 73], seogwipo: [48, 85] }
  });
  const heroImageRequestIds = new WeakMap();
  // 담당자 확인 필요: 전국 안내번호가 맞는지
  const NATIONAL_FERRY_INFO_PHONE = '1544-1114';
  const PREVIEW_CONTACT = NATIONAL_FERRY_INFO_PHONE;
  const PREVIEW_DURATION = '1:00';
  const isFieldPending = window.PortalFieldVerification.isFieldPending;
  const koreaMapBounds = Object.freeze({
    minX: 746111.0313,
    minY: 1458603.1919,
    maxX: 1387949.157,
    maxY: 2068443.9535,
    width: 720,
    height: 684,
    padding: 16
  });
  function localize(value) {
    if (typeof value === 'string') return value;
    return value?.ko || value?.en || '';
  }

  function infoPendingText() {
    return window.i18n?.t('portalV2.infoPending') || '정보 확인 중';
  }

  function getCoastProvinceCodes(coastId = '') {
    return Array.from(coastProvinceCodes[coastId] || []);
  }

  function formatTerminalDisplayName(regionName = '', terminalName = '') {
    const normalizedRegionName = regionName.trim();
    const normalizedTerminalName = terminalName.trim();
    if (!normalizedRegionName || !normalizedTerminalName || normalizedTerminalName.includes(normalizedRegionName)) {
      return normalizedTerminalName;
    }
    return `${normalizedRegionName} ${normalizedTerminalName}`;
  }

  function resolveWeatherIcon(condition = '') {
    const normalizedCondition = String(condition).trim().toLocaleLowerCase('ko-KR');
    const iconName = [
      { keywords: ['뇌우', '천둥', '번개'], name: 'extreme-thunderstorms' },
      { keywords: ['흐리고 한때 비', '흐리고 비', '흐림 후 비'], name: 'overcast-rain' },
      { keywords: ['진눈깨비'], name: 'sleet' },
      { keywords: ['우박'], name: 'hail' },
      { keywords: ['눈'], name: 'snow' },
      { keywords: ['이슬비'], name: 'drizzle' },
      { keywords: ['비', '소나기'], name: 'rain' },
      { keywords: ['안개'], name: 'fog-day' },
      { keywords: ['박무', '연무'], name: 'haze-day' },
      { keywords: ['황사'], name: 'dust-day' },
      { keywords: ['구름 조금'], name: 'partly-cloudy-day' },
      { keywords: ['구름 많음'], name: 'cloudy' },
      { keywords: ['흐림', '흐린'], name: 'overcast' },
      { keywords: ['구름'], name: 'cloudy' },
      { keywords: ['맑음', '맑아'], name: 'clear-day' }
    ].find(({ keywords }) => keywords.some((keyword) => normalizedCondition.includes(keyword)))?.name || 'cloudy';

    return `common/images/weather/${iconName}.svg`;
  }

  function formatRouteDuration(value = '') {
    const normalizedValue = String(value).trim();
    const match = normalizedValue.match(/^(\d{1,2}):(\d{2})$/);
    if (!match) return normalizedValue;
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    return [hours ? `${hours}시간` : '', minutes ? `${minutes}분` : ''].filter(Boolean).join(' ');
  }

  function formatRouteFrequency(value = '') {
    const normalizedValue = String(value).trim();
    if (!normalizedValue) return '운항 일정 확인';
    if (normalizedValue.includes('운항')) return normalizedValue;
    if (normalizedValue.includes('1일')) return `${normalizedValue} 운항`;
    return `1일 ${normalizedValue} 운항`;
  }

  function buildWeatherView(regionId, weatherData = {}, routeIndex = 0) {
    const areas = weatherData.areas || [];
    const fallbackAreaId = weatherAreaFallbacks[regionId];
    const area = areas.find((item) => item.id === regionId)
      || areas.find((item) => item.id === fallbackAreaId);
    const routes = area?.routes || [];
    const route = routes.length ? routes[routeIndex % routes.length] : null;
    const routeCycle = routes.length ? Math.floor(routeIndex / routes.length) : 0;
    const currentForecast = route?.forecast?.[0];
    const visibility = route?.observation?.visibility;
    const advisory = route?.advisories?.[0];

    if (!route) return null;
    const baseCondition = routes[0]?.forecast?.[0]?.condition;
    const baseConditionIndex = terminalWeatherConditions.indexOf(baseCondition);
    const conditionStartIndex = baseConditionIndex < 0 ? 0 : baseConditionIndex;
    const condition = terminalWeatherConditions[
      (conditionStartIndex + routeIndex) % terminalWeatherConditions.length
    ];
    const direction = route.current?.direction || '-';
    const vary = (value, adjustment) => {
      const numericValue = Number(value);
      if (!Number.isFinite(numericValue)) return '-';
      return Math.round((numericValue + adjustment * routeCycle) * 10) / 10;
    };
    const temperature = vary(route.current?.temperature, 0.4);
    const wind = vary(route.current?.wind, 0.6);
    const waveMin = vary(currentForecast?.waveMin, 0.2);
    const waveMax = vary(currentForecast?.waveMax, 0.2);
    const variedVisibility = Number.isFinite(visibility)
      ? Math.max(1000, visibility - routeCycle * 1000)
      : null;
    const windSpeed = `${wind}m/s`;
    return {
      area: route.label || area.label || '',
      condition,
      temperature: `${temperature}℃`,
      direction,
      windSpeed,
      wind: `${direction} ${windSpeed}`,
      wave: `${waveMin}~${waveMax}m`,
      visibility: Number.isFinite(variedVisibility) ? `${variedVisibility / 1000}km` : '-',
      statusLevel: route.status?.level || 'success',
      statusLabel: weatherStatusLabels[route.status?.level] || '운항 확인',
      ...(advisory ? {
        advisory: {
          level: advisory.level || 'warning',
          title: advisory.title || '기상특보',
          area: advisory.area || route.label || area.label || '',
          message: advisory.note || ''
        }
      } : {}),
      updatedAt: weatherData.updatedAt || ''
    };
  }

  function buildRegionView(regionId, portalData = {}, registry = [], weatherData = {}) {
    const region = portalData.regions?.[regionId] || {};
    const definition = registry.find((item) => item.key === regionId) || {};
    const terminal = region.terminals?.[0] || {};
    const regionName = localize(region.label) || definition.portalLabelKo || definition.nameKo || '';
    const folder = terminal.folder || definition.folder;
    const terminalOrder = terminalTypeOrders[regionId] || [];
    const mapTerminals = (region.terminals || []).map((item) => {
      const routes = item.routes || [];
      return {
        id: item.id || item.type || '',
        type: item.type || '',
        name: localize(item.name),
        description: localize(item.description) || localize(item.hoursNote),
        address: isFieldPending(item, null, 'address') ? infoPendingText() : localize(item.address),
        phone: item.phone || region.phone || NATIONAL_FERRY_INFO_PHONE,
        displayContact: PREVIEW_CONTACT,
        coords: item.coords,
        href: (item.folder || definition.folder) ? paths.region(item.folder || definition.folder) : paths.portal('terminal/map.html'),
        routes: routes.map((route) => localize(route.name)).filter(Boolean).slice(0, 3),
        routeDetails: routes.map((route) => {
          const duration = localize(route.duration);
          const frequency = localize(route.frequency);
          return {
            name: localize(route.name),
            duration: isFieldPending(item, route, 'duration') || !duration ? PREVIEW_DURATION : duration,
            frequency: isFieldPending(item, route, 'frequency') ? infoPendingText() : frequency
          };
        }).filter((route) => route.name).slice(0, 3)
      };
    }).sort((a, b) => {
      const aIndex = terminalOrder.indexOf(a.type);
      const bIndex = terminalOrder.indexOf(b.type);
      return (aIndex < 0 ? terminalOrder.length : aIndex) - (bIndex < 0 ? terminalOrder.length : bIndex);
    });
    const terminalWeather = mapTerminals.map((_, index) => buildWeatherView(regionId, weatherData, index));

    return {
      regionId,
      regionName,
      terminalName: formatTerminalDisplayName(
        regionName,
        localize(terminal.name) || localize(region.summaryName)
      ),
      description: localize(terminal.description),
      phone: region.phone || NATIONAL_FERRY_INFO_PHONE,
      href: folder ? paths.region(folder) : paths.portal('terminal/map.html'),
      image: regionImages[regionId] || regionImages.incheon,
      imageAlt: `${regionName} 여객선터미널과 바다 풍경`,
      weather: terminalWeather[0] || buildWeatherView(regionId, weatherData),
      terminalWeather,
      mapTerminals
    };
  }

  function setText(root, selector, value) {
    const element = root.querySelector(selector);
    if (element) element.textContent = value || '';
    root.querySelectorAll(selector).forEach((matchingElement) => {
      matchingElement.textContent = value || '';
    });
  }

  function getTerminalGuideHref(href = '') {
    const value = String(href || '');
    return /\/index\.html(?:[?#].*)?$/.test(value)
      ? value.replace(/\/index\.html(?=([?#].*)?$)/, '/guide.html')
      : value || 'terminal/map.html';
  }

  function applyTerminalGuideLinks(root, href) {
    const guideHref = getTerminalGuideHref(href);
    root.querySelectorAll('[data-v2-terminal-guide-link]').forEach((guideLink) => {
      guideLink.href = guideHref;
    });
  }

  function applyWeatherView(root, weather) {
    if (!root || !weather) return;
    const weatherStatus = root.querySelector('[data-v2-weather-status]');
    const weatherAdvisory = root.querySelector('[data-v2-weather-advisory]');
    const weatherIcon = root.querySelector('[data-v2-weather-icon]');
    setText(root, '[data-v2-weather-area]', weather.area);
    setText(root, '[data-v2-weather-condition]', weather.condition);
    setText(root, '[data-v2-weather-temperature]', weather.temperature);
    setText(root, '[data-v2-weather-updated]', weather.updatedAt);
    setText(root, '[data-v2-weather-direction]', weather.direction);
    setText(root, '[data-v2-weather-speed]', weather.windSpeed);
    setText(root, '[data-v2-weather-wind]', weather.wind);
    setText(root, '[data-v2-weather-wave]', weather.wave);
    setText(root, '[data-v2-weather-visibility]', weather.visibility);
    setText(root, '[data-v2-weather-status]', weather.statusLabel);
    if (weatherStatus) weatherStatus.dataset.level = weather.statusLevel;
    if (weatherAdvisory) {
      const advisory = weather.advisory;
      const advisoryTitle = root.querySelector('[data-v2-weather-advisory-title]');
      const advisoryMessage = root.querySelector('[data-v2-weather-advisory-message]');
      const title = String(advisory?.title || '');
      const area = String(advisory?.area || '');
      const displayTitle = area && /주의보(?:·[^ ]+주의보)? 발표$/.test(title)
        ? `${area}에 ${title.replace(/ 발표$/, '')}가 발효 중입니다.`
        : [area, title].filter(Boolean).join(' · ');
      if (advisoryTitle) advisoryTitle.textContent = displayTitle;
      if (advisoryMessage) advisoryMessage.textContent = advisory?.message || '';
      weatherAdvisory.hidden = !advisory;
      if (advisory) weatherAdvisory.dataset.level = advisory.level;
      else delete weatherAdvisory.dataset.level;
    }
    if (weatherIcon) {
      weatherIcon.src = resolveWeatherIcon(weather.condition);
      weatherIcon.alt = `${weather.condition} 날씨 아이콘`;
    }
  }

  function formatMapTerminalLabel(name = '', type = '') {
    if (terminalTypeLabels[type]) return terminalTypeLabels[type];
    const harborEnd = name.indexOf('항');
    if (harborEnd >= 0) return name.slice(0, harborEnd + 1).trim();
    return name.replace(/\s*(?:연안|국제)?\s*여객선?\s*터미널.*$/, '').trim();
  }

  function projectTerminalCoordinate(coords = {}) {
    const latitude = Number(coords.lat);
    const longitude = Number(coords.lng);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;

    const semiMajorAxis = 6378137;
    const flattening = 1 / 298.257222101;
    const eccentricitySquared = flattening * (2 - flattening);
    const secondEccentricitySquared = eccentricitySquared / (1 - eccentricitySquared);
    const scaleFactor = 0.9996;
    const falseEasting = 1000000;
    const falseNorthing = 2000000;
    const latitudeOfOrigin = 38 * Math.PI / 180;
    const centralMeridian = 127.5 * Math.PI / 180;
    const phi = latitude * Math.PI / 180;
    const lambda = longitude * Math.PI / 180;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    const tanPhi = Math.tan(phi);
    const n = semiMajorAxis / Math.sqrt(1 - eccentricitySquared * sinPhi * sinPhi);
    const t = tanPhi * tanPhi;
    const c = secondEccentricitySquared * cosPhi * cosPhi;
    const a = (lambda - centralMeridian) * cosPhi;
    const meridionalArc = (angle) => semiMajorAxis * (
      (1 - eccentricitySquared / 4 - 3 * eccentricitySquared ** 2 / 64 - 5 * eccentricitySquared ** 3 / 256) * angle
      - (3 * eccentricitySquared / 8 + 3 * eccentricitySquared ** 2 / 32 + 45 * eccentricitySquared ** 3 / 1024) * Math.sin(2 * angle)
      + (15 * eccentricitySquared ** 2 / 256 + 45 * eccentricitySquared ** 3 / 1024) * Math.sin(4 * angle)
      - (35 * eccentricitySquared ** 3 / 3072) * Math.sin(6 * angle)
    );
    const x = falseEasting + scaleFactor * n * (
      a + (1 - t + c) * a ** 3 / 6
      + (5 - 18 * t + t ** 2 + 72 * c - 58 * secondEccentricitySquared) * a ** 5 / 120
    );
    const y = falseNorthing + scaleFactor * (
      meridionalArc(phi) - meridionalArc(latitudeOfOrigin)
      + n * tanPhi * (
        a ** 2 / 2
        + (5 - t + 9 * c + 4 * c ** 2) * a ** 4 / 24
        + (61 - 58 * t + t ** 2 + 600 * c - 330 * secondEccentricitySquared) * a ** 6 / 720
      )
    );
    const sourceWidth = koreaMapBounds.maxX - koreaMapBounds.minX;
    const sourceHeight = koreaMapBounds.maxY - koreaMapBounds.minY;
    const scale = Math.min(
      (koreaMapBounds.width - koreaMapBounds.padding * 2) / sourceWidth,
      (koreaMapBounds.height - koreaMapBounds.padding * 2) / sourceHeight
    );
    const offsetX = (koreaMapBounds.width - sourceWidth * scale) / 2;
    const offsetY = (koreaMapBounds.height - sourceHeight * scale) / 2;
    return {
      x: (offsetX + (x - koreaMapBounds.minX) * scale) / koreaMapBounds.width * 100,
      y: (offsetY + (koreaMapBounds.maxY - y) * scale) / koreaMapBounds.height * 100
    };
  }

  function getIndexMapTerminalPosition(regionId, terminalType) {
    const position = indexMapTerminalPositions[regionId]?.[terminalType];
    return position ? { x: position[0], y: position[1] } : null;
  }

  function setTerminalSelectionState(root, isSelected) {
    if (!root) return;
    const finder = root.querySelector?.('.portal-v2-finder');
    const summary = root.querySelector?.('.portal-v2-summary');
    finder?.classList?.toggle('is-browsing', !isSelected);
    summary?.classList?.toggle('is-empty', !isSelected);
    summary?.classList?.toggle('is-route-selected', isSelected);
    if (!isSelected) {
      root.querySelectorAll?.('[data-terminal-id]').forEach((control) => {
        control.setAttribute?.('aria-pressed', 'false');
        if (control.dataset) delete control.dataset.selectedTerminalName;
      });
    }
  }

  function applyMapSvgState(root, coastId = '') {
    const map = root?.querySelector?.('.portal-v2-map');
    const codes = new Set(getCoastProvinceCodes(coastId));
    map?.querySelectorAll?.('[data-sido-code]').forEach((region) => {
      region.classList?.toggle('is-coast-selected', codes.has(region.dataset?.sidoCode));
    });
  }

  async function loadInlineMapSvg(root, fetchImpl = window.fetch?.bind(window)) {
    const host = root?.querySelector?.('[data-v2-map-svg]');
    const map = root?.querySelector?.('.portal-v2-map');
    if (!host || !map || typeof fetchImpl !== 'function') return false;
    try {
      const response = await fetchImpl(paths.common('images/korea-administrative-map.svg'));
      if (!response?.ok) return false;
      host.innerHTML = await response.text();
      const svg = host.querySelector?.('svg');
      if (!svg) return false;
      svg.querySelector?.('rect')?.remove?.();
      svg.classList?.add('portal-v2-map__svg');
      svg.setAttribute?.('aria-hidden', 'true');
      svg.removeAttribute?.('role');
      map.classList?.add('has-inline-svg');
      applyMapSvgState(root, map.dataset?.zoomCoast || '');
      return true;
    } catch (error) {
      return false;
    }
  }

  function renderMapTerminals(root, terminals = [], onSelect, regionId = '') {
    const layer = root.querySelector('[data-v2-terminal-markers]');
    const ownerDocument = root.ownerDocument || (typeof document !== 'undefined' ? document : null);
    if (!layer || !ownerDocument) return;

    const markers = terminals.map((terminal) => ({
      terminal,
      position: getIndexMapTerminalPosition(regionId, terminal.type)
    })).filter(({ terminal, position }) => terminal.name && position).map(({ terminal, position }, index) => {
      const marker = ownerDocument.createElement('button');
      const pin = ownerDocument.createElement('i');
      const label = ownerDocument.createElement('b');
      marker.className = 'portal-v2-terminal-marker';
      marker.setAttribute('type', 'button');
      marker.setAttribute('data-terminal-id', terminal.id);
      marker.setAttribute('data-terminal-type', terminal.type);
      marker.setAttribute('data-terminal-name', terminal.name);
      marker.setAttribute('aria-label', terminal.name);
      marker.setAttribute('aria-pressed', 'false');
      marker.style.setProperty('--terminal-x', `${position.x}%`);
      marker.style.setProperty('--terminal-y', `${position.y}%`);
      pin.setAttribute('aria-hidden', 'true');
      label.textContent = formatMapTerminalLabel(terminal.name, terminal.type);
      marker.append(pin, label);
      if (typeof onSelect === 'function') {
        marker.addEventListener('click', () => onSelect(terminal));
      }
      return marker;
    });

    layer.replaceChildren(...markers);
  }

  function renderTerminalRoutes(root, routeDetails = [], regionId = '') {
    const container = root?.querySelector('[data-v2-terminal-routes]');
    if (!container) return;
    const details = routeDetails.map((route) => (
      typeof route === 'string' ? { name: route, duration: '', frequency: '' } : route
    )).filter((route) => route?.name);
    const emptyText = window.i18n?.t('portalV2.routesEmpty') || '주요 항로 정보 준비 중';
    const parsedRoutes = details.map((route) => {
      const segments = route.name.split(/→|↔/).map((segment) => segment.trim()).filter(Boolean);
      return {
        name: route.name,
        origin: segments.length > 1 ? segments[0] : '',
        destination: segments.length > 1 ? segments[segments.length - 1] : route.name,
        duration: !route.duration || route.duration === infoPendingText() || route.duration === PREVIEW_DURATION ? PREVIEW_DURATION : formatRouteDuration(route.duration),
        frequency: formatRouteFrequency(route.frequency)
      };
    });
    const origins = [...new Set(parsedRoutes.map((route) => route.origin).filter(Boolean))];
    const destinations = parsedRoutes.map((route) => route.destination).filter(Boolean);
    const hasSharedOrigin = origins.length === 1;
    const displayText = hasSharedOrigin
      ? `${origins[0]} → ${destinations.join(', ')}`
      : (parsedRoutes.map((route) => route.name).join(' · ') || emptyText);
    if (container) {
      const ownerDocument = root.ownerDocument || (typeof document !== 'undefined' ? document : null);
      if (ownerDocument && typeof container.replaceChildren === 'function' && parsedRoutes.length) {
        if (hasSharedOrigin) {
          const destinationGrid = ownerDocument.createElement('div');
          destinationGrid.className = 'portal-v2-route-destination-grid';
          parsedRoutes.forEach((route) => {
            const card = ownerDocument.createElement('article');
            const path = ownerDocument.createElement('div');
            const origin = ownerDocument.createElement('strong');
            const arrow = ownerDocument.createElement('span');
            const destination = ownerDocument.createElement('strong');
            const meta = ownerDocument.createElement('div');
            const duration = ownerDocument.createElement('span');
            const durationLabel = ownerDocument.createElement('span');
            const durationValue = ownerDocument.createElement('strong');
            const actions = ownerDocument.createElement('div');
            const operation = ownerDocument.createElement('a');
            const booking = ownerDocument.createElement('a');
            card.className = 'portal-v2-route-destination-card';
            path.className = 'portal-v2-route-card__path';
            origin.className = 'portal-v2-route-card__origin';
            origin.textContent = route.origin;
            arrow.className = 'portal-v2-route-card__arrow';
            arrow.setAttribute('aria-hidden', 'true');
            arrow.textContent = '→';
            destination.className = 'portal-v2-route-card__destination';
            destination.textContent = route.destination;
            path.append(origin, arrow, destination);
            meta.className = 'portal-v2-route-card__meta';
            duration.className = 'portal-v2-route-card__duration';
            durationLabel.className = 'portal-v2-route-card__duration-label';
            durationLabel.textContent = '소요시간';
            durationValue.className = 'portal-v2-route-card__duration-value';
            durationValue.textContent = route.duration;
            duration.append(durationLabel, durationValue);
            meta.append(duration);
            actions.className = 'portal-v2-route-card__actions';
            operation.className = 'btn btn--sm btn--outline portal-v2-route-card__operation';
            operation.setAttribute('href', 'schedule/operation.html');
            operation.setAttribute('aria-label', `${route.destination} 항로 운항정보 보기`);
            operation.textContent = '운항정보';
            booking.className = 'btn btn--sm btn--outline portal-v2-route-card__booking';
            booking.setAttribute('href', 'https://island.theksa.co.kr/');
            booking.setAttribute('target', '_blank');
            booking.setAttribute('rel', 'noopener');
            booking.setAttribute('aria-label', `${route.destination} 항로 예매 사이트 새 창 열림`);
            booking.textContent = '예매하기';
            actions.append(operation, booking);
            card.append(path, meta, actions);
            destinationGrid.append(card);
          });
          container.replaceChildren(destinationGrid);
        } else {
          const chips = parsedRoutes.map((route) => {
            const chip = ownerDocument.createElement('a');
            chip.className = 'portal-v2-route-chip';
            chip.setAttribute('href', 'schedule/operation.html');
            chip.textContent = route.name;
            return chip;
          });
          container.replaceChildren(...chips);
        }
      } else {
        container.textContent = displayText;
      }
    }
  }

  function transitionHeroImage(image, nextSrc, nextAlt, options = {}) {
    if (!image || !nextSrc) return;
    const currentSrc = image.getAttribute?.('src') || image.src;
    if (currentSrc === nextSrc) {
      heroImageRequestIds.set(image, (heroImageRequestIds.get(image) || 0) + 1);
      image.alt = nextAlt || '';
      image.classList?.remove('is-switching');
      image.parentElement?.classList?.remove('is-hero-transitioning');
      if (image.parentElement?.style) image.parentElement.style.backgroundImage = '';
      return;
    }

    const prefersReducedMotion = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const createImage = options.createImage
      || (typeof window.Image === 'function' ? () => new window.Image() : null);
    const schedule = options.schedule
      || (typeof window.setTimeout === 'function' ? window.setTimeout.bind(window) : null);

    if (prefersReducedMotion || !createImage || !schedule) {
      image.src = nextSrc;
      image.alt = nextAlt || '';
      return;
    }

    const requestId = (heroImageRequestIds.get(image) || 0) + 1;
    heroImageRequestIds.set(image, requestId);
    const preload = createImage();
    const isCurrentRequest = () => heroImageRequestIds.get(image) === requestId;
    const stage = image.parentElement;
    const clearTransitionBackdrop = () => {
      if (!stage) return;
      stage.classList?.remove('is-hero-transitioning');
      if (stage.style) stage.style.backgroundImage = '';
    };
    const applyImmediately = () => {
      if (!isCurrentRequest()) return;
      image.src = nextSrc;
      image.alt = nextAlt || '';
      image.classList?.remove('is-switching');
      clearTransitionBackdrop();
    };

    preload.onload = () => {
      if (!isCurrentRequest()) return;
      if (stage?.style) {
        stage.style.backgroundImage = `url(${JSON.stringify(currentSrc)})`;
        stage.classList?.add('is-hero-transitioning');
      }
      image.classList?.add('is-switching');
      schedule(() => {
        if (!isCurrentRequest()) return;
        image.src = nextSrc;
        image.alt = nextAlt || '';
        schedule(() => {
          if (!isCurrentRequest()) return;
          image.classList?.remove('is-switching');
          schedule(() => {
            if (isCurrentRequest()) clearTransitionBackdrop();
          }, 600);
        }, 40);
      }, 180);
    };
    preload.onerror = applyImmediately;
    preload.src = nextSrc;
  }

  function applyTerminalView(root, terminal, regionName = '', weather = null, regionId = '') {
    if (!root || !terminal) return;
    setTerminalSelectionState(root, true);
    const phone = root.querySelector('[data-v2-region-phone]');
    const link = root.querySelector('[data-v2-region-link]');
    setText(root, '[data-v2-terminal-name]', formatTerminalDisplayName(regionName, terminal.name));
    renderTerminalRoutes(root, terminal.routeDetails?.length ? terminal.routeDetails : terminal.routes, regionId);
    setText(root, '[data-v2-terminal-address]', terminal.address);
    setText(root, '[data-v2-contact-value]', terminal.displayContact || PREVIEW_CONTACT);
    if (phone) {
      phone.textContent = terminal.phone || '';
      phone.href = `tel:${String(terminal.phone || '').replace(/[^0-9]/g, '')}`;
    }
    if (link) link.href = terminal.href || 'terminal/map.html';
    applyTerminalGuideLinks(root, terminal.href);
    applyWeatherView(root, weather);
    root.querySelectorAll('[data-terminal-id]').forEach((marker) => {
      marker.setAttribute('aria-pressed', String(marker.dataset.terminalId === terminal.id));
    });
  }

  function applyRegionView(root, view, onTerminalSelect) {
    const image = root.querySelector('[data-v2-region-image]');

    if (image) {
      transitionHeroImage(image, view.image, view.imageAlt);
    }
    renderMapTerminals(root, view.mapTerminals, onTerminalSelect, view.regionId);
    root.querySelectorAll('[data-region-id]').forEach((control) => {
      control.setAttribute('aria-pressed', 'false');
      if (control.dataset) delete control.dataset.selectedTerminalName;
    });
    setTerminalSelectionState(root, false);
  }

  function toggleMapZoom(root, regionId) {
    const map = root?.querySelector('.portal-v2-map');
    if (!map) return;

    if (!regionId) {
      map.classList.remove('is-region-zoomed');
      map.removeAttribute('data-zoom-region');
      return;
    }

    map.dataset.zoomRegion = regionId;
    map.classList.add('is-region-zoomed');
  }

  function setMapRegionMarkerVisibility(root, coastId = '') {
    root?.querySelectorAll?.('.portal-v2-map__marker[data-region-id]').forEach((marker) => {
      const coasts = String(marker.dataset?.coastId || '').split(/\s+/).filter(Boolean);
      const isVisible = !coastId || coasts.includes(coastId);
      marker.hidden = !isVisible;
      marker.tabIndex = isVisible ? 0 : -1;
      marker.setAttribute?.('aria-pressed', 'false');
    });
  }

  function setMapCoastView(root, coastId = '', regionId = '') {
    const map = root?.querySelector('.portal-v2-map');
    if (!map) return;

    map.classList.remove('is-region-zoomed');
    if (!coastId) {
      map.classList.remove('is-coast-zoomed');
      map.removeAttribute('data-zoom-coast');
      map.removeAttribute('data-zoom-region');
      setMapRegionMarkerVisibility(root);
      applyMapSvgState(root);
      return;
    }

    map.dataset.zoomCoast = coastId;
    if (regionId) map.dataset.zoomRegion = regionId;
    else map.removeAttribute('data-zoom-region');
    map.classList.add('is-coast-zoomed');
    setMapRegionMarkerVisibility(root, coastId);
    applyMapSvgState(root, coastId);
  }

  function handleMapCanvasClick(root, event) {
    const map = root?.querySelector('.portal-v2-map');
    if (!map?.classList.contains('is-region-zoomed') && !map?.classList.contains('is-coast-zoomed')) return;
    if (event?.target?.closest?.('.portal-v2-terminal-marker')) return;
    if (event?.target?.closest?.('.portal-v2-map__marker')) return;
    toggleMapZoom(root);
    setMapCoastView(root);
  }

  function setMobileMapOpen(root, isOpen) {
    const map = root?.querySelector('.portal-v2-map');
    const button = root?.querySelector('[data-v2-mobile-map-toggle]');
    if (!map || !button) return;
    map.classList.toggle('is-mobile-map-open', isOpen);
    button.setAttribute('aria-expanded', String(isOpen));
    button.textContent = window.i18n?.t(isOpen ? 'portalV2.mapHide' : 'portalV2.mapShow')
      || (isOpen ? '지도 닫기' : '지도 보기');
    if (isOpen) map.scrollIntoView?.({ block: 'start' });
  }

  function filterRegionControls(root, query = '', coastId = '') {
    if (!root) return;
    const normalizedQuery = String(query).trim().toLocaleLowerCase('ko-KR');
    const controls = Array.from(root.querySelectorAll('.portal-v2-region-list [data-region-id]'));
    let visibleCount = 0;

    controls.forEach((control) => {
      const searchTerms = String(control.dataset?.searchTerms || control.textContent || '')
        .trim()
        .toLocaleLowerCase('ko-KR');
      const matchesQuery = !normalizedQuery || searchTerms.includes(normalizedQuery);
      const matchesCoast = !coastId || control.dataset?.coastId === coastId;
      const isVisible = matchesQuery && matchesCoast;
      control.hidden = !isVisible;
      if (isVisible) visibleCount += 1;
    });

    root.querySelectorAll('.portal-v2-region-group, .terminal-directory-coast-group').forEach((group) => {
      if (typeof group.querySelectorAll !== 'function') return;
      const groupControls = Array.from(group.querySelectorAll('[data-region-id]'));
      group.hidden = groupControls.length > 0 && groupControls.every((control) => control.hidden);
    });

    const emptyMessage = root.querySelector('[data-v2-region-search-empty]');
    if (emptyMessage) emptyMessage.hidden = visibleCount > 0;
    return visibleCount;
  }

  function sortTerminalEntries(entries = []) {
    return [...entries].sort((a, b) => String(a?.label || '').localeCompare(
      String(b?.label || ''),
      'ko-KR'
    ));
  }

  function updateTerminalCount(root, count = 0) {
    const countElement = root?.querySelector('[data-v2-terminal-count]');
    if (countElement) countElement.textContent = `총 ${Math.max(0, Number(count) || 0)}개`;
  }

  function getQuickMenuPage(currentPage, direction, itemCount, visibleCount) {
    const pageCount = Math.max(1, Math.ceil(itemCount / visibleCount));
    return (currentPage + direction + pageCount) % pageCount;
  }

  function getQuickMenuVisibleCount(viewportWidth, itemCount = 6) {
    const responsiveCount = viewportWidth <= 700 ? 1 : viewportWidth <= 1023 ? 3 : 6;
    return Math.min(responsiveCount, itemCount);
  }

  function getNearestHelpQuestionIndex(containerCenter, itemCenters = []) {
    if (!itemCenters.length) return 0;
    return itemCenters.reduce((nearestIndex, itemCenter, index) => (
      Math.abs(itemCenter - containerCenter) < Math.abs(itemCenters[nearestIndex] - containerCenter)
        ? index
        : nearestIndex
    ), 0);
  }

  function getHelpQuestionWheelTargetIndex(currentIndex, direction, itemCount) {
    if (!itemCount) return 0;
    return Math.min(itemCount - 1, Math.max(0, currentIndex + Math.sign(direction)));
  }

  function getInitialHelpQuestionIndex(itemCount) {
    return Math.min(2, Math.max(0, itemCount - 1));
  }

  function getHelpQuestionLoopOffset(cloneGroup, cycleHeight) {
    if (!cycleHeight) return 0;
    if (cloneGroup === 'before') return cycleHeight;
    if (cloneGroup === 'after') return -cycleHeight;
    return 0;
  }

  function applyHelpQuestionLoopOffset(questionList, loopOffset, requestFrame = window.requestAnimationFrame) {
    if (!questionList || !loopOffset) return;
    const previousScrollBehavior = questionList.style.scrollBehavior;
    const previousScrollSnapType = questionList.style.scrollSnapType;
    questionList.classList.add('is-loop-resetting');
    questionList.style.scrollBehavior = 'auto';
    questionList.style.scrollSnapType = 'none';
    questionList.scrollTop += loopOffset;
    requestFrame(() => {
      questionList.style.scrollBehavior = previousScrollBehavior;
      questionList.style.scrollSnapType = previousScrollSnapType;
      questionList.classList.remove('is-loop-resetting');
    });
  }

  function scheduleHelpQuestionLoopReset(currentTimer, clearTimer, setTimer, callback) {
    if (currentTimer) clearTimer(currentTimer);
    return setTimer(callback, 140);
  }

  function getHelpQuestionVisualState(containerCenter, containerHeight, itemCenter) {
    if (!containerHeight) return { opacity: 1, scale: 1.04, blur: 0 };
    const distanceRatio = Math.min(Math.abs(itemCenter - containerCenter) / (containerHeight / 2), 1);
    const stops = [
      { ratio: 0, opacity: 1, scale: 1.04, blur: 0 },
      { ratio: 0.325, opacity: 0.74, scale: 0.96, blur: 0.3 },
      { ratio: 0.65, opacity: 0.42, scale: 0.91, blur: 0.7 },
      { ratio: 1, opacity: 0.08, scale: 0.86, blur: 1.2 }
    ];
    const upperIndex = stops.findIndex((stop) => distanceRatio <= stop.ratio);
    const upper = stops[upperIndex < 0 ? stops.length - 1 : upperIndex];
    const lower = stops[Math.max(0, (upperIndex < 0 ? stops.length - 1 : upperIndex) - 1)];
    const progress = upper.ratio === lower.ratio
      ? 0
      : (distanceRatio - lower.ratio) / (upper.ratio - lower.ratio);
    const interpolate = (start, end) => Math.round((start + ((end - start) * progress)) * 100) / 100;
    return {
      opacity: interpolate(lower.opacity, upper.opacity),
      scale: interpolate(lower.scale, upper.scale),
      blur: interpolate(lower.blur, upper.blur)
    };
  }

  function initHelpQuestionWheel(root) {
    const questionList = root?.querySelector?.('[data-v2-help-questions]');
    if (!questionList) return;
    const questions = Array.from(questionList.querySelectorAll('[data-v2-help-question]'));
    if (!questions.length) return;
    const createLoopClone = (question, cloneGroup) => {
      const clone = question.cloneNode(true);
      clone.removeAttribute('data-v2-help-question');
      clone.setAttribute('data-v2-help-wheel-clone', cloneGroup);
      clone.setAttribute('aria-hidden', 'true');
      clone.setAttribute('tabindex', '-1');
      return clone;
    };
    const beforeClones = questions.map((question) => createLoopClone(question, 'before'));
    const afterClones = questions.map((question) => createLoopClone(question, 'after'));
    beforeClones.forEach((clone) => questionList.insertBefore(clone, questions[0]));
    afterClones.forEach((clone) => questionList.append(clone));
    const wheelQuestions = [...beforeClones, ...questions, ...afterClones];
    let scrollFrame = 0;
    let loopResetTimer = 0;
    let wheelUnlockTimer = 0;
    let wheelInputLocked = false;
    let cycleHeight = 0;

    const render = () => {
      let listRect = questionList.getBoundingClientRect();
      let containerCenter = listRect.top + (listRect.height / 2);
      let itemCenters = wheelQuestions.map((question) => {
        const questionRect = question.getBoundingClientRect();
        return questionRect.top + (questionRect.height / 2);
      });
      const currentIndex = getNearestHelpQuestionIndex(containerCenter, itemCenters);
      wheelQuestions.forEach((question, index) => {
        const distance = Math.abs(index - currentIndex);
        const visualState = getHelpQuestionVisualState(containerCenter, listRect.height, itemCenters[index]);
        question.style.setProperty('--portal-v2-help-question-opacity', String(visualState.opacity));
        question.style.setProperty('--portal-v2-help-question-scale', String(visualState.scale));
        question.style.setProperty('--portal-v2-help-question-blur', String(visualState.blur));
        question.classList.toggle('is-current', distance === 0);
        question.classList.toggle('is-nearby', distance === 1);
        if (distance === 0) question.setAttribute('aria-current', 'true');
        else question.removeAttribute('aria-current');
      });
    };

    const resetLoopPosition = () => {
      const listRect = questionList.getBoundingClientRect();
      const containerCenter = listRect.top + (listRect.height / 2);
      const itemCenters = wheelQuestions.map((question) => {
        const questionRect = question.getBoundingClientRect();
        return questionRect.top + (questionRect.height / 2);
      });
      const currentIndex = getNearestHelpQuestionIndex(containerCenter, itemCenters);
      const loopOffset = getHelpQuestionLoopOffset(
        wheelQuestions[currentIndex].getAttribute('data-v2-help-wheel-clone') || '',
        cycleHeight
      );
      if (!loopOffset) return;
      applyHelpQuestionLoopOffset(questionList, loopOffset);
      render();
    };

    const scheduleRender = () => {
      if (scrollFrame) return;
      scrollFrame = window.requestAnimationFrame(() => {
        scrollFrame = 0;
        render();
      });
    };

    const getQuestionTargetTop = (question) => {
      const listRect = questionList.getBoundingClientRect();
      const questionRect = question.getBoundingClientRect();
      return questionList.scrollTop
        + (questionRect.top + (questionRect.height / 2))
        - (listRect.top + (listRect.height / 2));
    };

    questionList.addEventListener('wheel', (event) => {
      if (event.ctrlKey || Math.abs(event.deltaY) < 1) return;
      event.preventDefault();
      if (wheelUnlockTimer) window.clearTimeout(wheelUnlockTimer);
      wheelUnlockTimer = window.setTimeout(() => {
        wheelInputLocked = false;
        wheelUnlockTimer = 0;
      }, 160);
      if (wheelInputLocked) return;
      wheelInputLocked = true;

      const listRect = questionList.getBoundingClientRect();
      const containerCenter = listRect.top + (listRect.height / 2);
      const itemCenters = wheelQuestions.map((question) => {
        const questionRect = question.getBoundingClientRect();
        return questionRect.top + (questionRect.height / 2);
      });
      const currentIndex = getNearestHelpQuestionIndex(containerCenter, itemCenters);
      const targetIndex = getHelpQuestionWheelTargetIndex(
        currentIndex,
        event.deltaY > 0 ? 1 : -1,
        wheelQuestions.length
      );
      const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      questionList.scrollTo({
        top: getQuestionTargetTop(wheelQuestions[targetIndex]),
        behavior: reducedMotion ? 'auto' : 'smooth'
      });
    }, { passive: false });

    questionList.addEventListener('scroll', () => {
      scheduleRender();
      loopResetTimer = scheduleHelpQuestionLoopReset(
        loopResetTimer,
        window.clearTimeout,
        window.setTimeout,
        resetLoopPosition
      );
    });
    window.addEventListener('resize', scheduleRender);
    questions.forEach((question) => {
      question.addEventListener('focus', () => {
        const targetTop = getQuestionTargetTop(question);
        const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        if (typeof questionList.scrollTo === 'function') {
          questionList.scrollTo({ top: targetTop, behavior: reducedMotion ? 'auto' : 'smooth' });
        } else {
          questionList.scrollTop = targetTop;
        }
      });
    });
    window.requestAnimationFrame(() => {
      cycleHeight = afterClones[0].getBoundingClientRect().top
        - questions[0].getBoundingClientRect().top;
      const initialQuestion = questions[getInitialHelpQuestionIndex(questions.length)];
      questionList.scrollTop = getQuestionTargetTop(initialQuestion);
      render();
    });
  }

  function initQuickMenu(root) {
    const quick = root?.querySelector?.('[data-v2-quick]');
    const track = quick?.querySelector?.('[data-v2-quick-track]');
    if (!quick || !track) return;

    const cards = Array.from(track.children);
    const pagination = quick.querySelector('[data-v2-quick-pagination]');
    let currentPage = 0;

    const visibleCount = () => getQuickMenuVisibleCount(window.innerWidth, cards.length);
    const render = () => {
      const visible = visibleCount();
      const pageCount = Math.max(1, Math.ceil(cards.length / visible));
      currentPage = Math.min(currentPage, pageCount - 1);
      track.style.setProperty('--portal-v2-quick-page', String(currentPage));
      track.style.setProperty('--portal-v2-quick-visible', String(visible));
      quick.querySelector('[data-v2-quick-prev]').hidden = pageCount === 1;
      quick.querySelector('[data-v2-quick-next]').hidden = pageCount === 1;
      pagination.hidden = pageCount === 1;
      pagination.replaceChildren(...Array.from({ length: pageCount }, (_, index) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.setAttribute('aria-label', `${index + 1}번째 빠른 서비스 페이지`);
        dot.setAttribute('aria-current', index === currentPage ? 'true' : 'false');
        dot.addEventListener('click', () => { currentPage = index; render(); });
        return dot;
      }));
    };
    const move = (direction) => {
      currentPage = getQuickMenuPage(currentPage, direction, cards.length, visibleCount());
      render();
    };

    quick.querySelector('[data-v2-quick-prev]')?.addEventListener('click', () => move(-1));
    quick.querySelector('[data-v2-quick-next]')?.addEventListener('click', () => move(1));
    window.addEventListener('resize', render);
    render();
  }

  function initTerminalHomepageNotice(root) {
    const dialog = root?.querySelector?.('[data-v2-homepage-dialog]');
    if (!dialog) return;
    root.querySelectorAll?.('[data-v2-region-link], [data-v2-map-home]').forEach((link) => {
      link.addEventListener('click', (event) => {
        if (link.dataset.v2ExternalLink === 'true') return;
        event.preventDefault();
        if (!dialog.open) dialog.showModal();
      });
    });
  }

  function initLegacy(root, portalData = {}, registry = [], weatherData = {}) {
    if (!root) return;
    initQuickMenu(root);
    initHelpQuestionWheel(root);
    loadInlineMapSvg(root);
    const selectRegion = (regionId, terminalId = '') => {
      const view = buildRegionView(regionId, portalData, registry, weatherData);
      const selectTerminal = (terminal) => {
        const terminalIndex = view.mapTerminals.findIndex((item) => item.id === terminal.id);
        applyTerminalView(
          root,
          terminal,
          view.regionName,
          view.terminalWeather[terminalIndex] || view.weather,
          view.regionId
        );
      };
      applyRegionView(root, view, selectTerminal);
      const selectedTerminal = terminalId
        ? view.mapTerminals.find((terminal) => terminal.id === terminalId)
        : null;
      if (selectedTerminal) {
        selectTerminal(selectedTerminal);
      } else {
        setTerminalSelectionState(root, false);
      }
    };
    const terminalControls = Array.from(root.querySelectorAll('.portal-v2-region-list [data-region-id]'));
    terminalControls.forEach((control) => {
      const region = portalData.regions?.[control.dataset.regionId] || {};
      const terminal = (region.terminals || []).find((item) => item.id === control.dataset.terminalId);
      control.dataset.searchTerms = [
        control.textContent,
        localize(region.label),
        localize(terminal?.name),
        localize(terminal?.address)
      ].filter(Boolean).join(' ');
    });
    root.querySelectorAll('[data-region-id]').forEach((control) => {
      control.setAttribute('aria-pressed', 'false');
      if (control.dataset) delete control.dataset.selectedTerminalName;
      control.addEventListener('click', () => {
        selectRegion(control.dataset.regionId, control.dataset.terminalId);
        if (control.dataset.terminalId) {
          setMapCoastView(root, control.dataset.coastId || activeCoastId || '', control.dataset.regionId);
          toggleMapZoom(root, control.dataset.regionId);
        } else {
          toggleMapZoom(root, control.dataset.regionId);
        }
      });
    });
    root.querySelector('[data-v2-mobile-map-toggle]')?.addEventListener('click', (event) => {
      setMobileMapOpen(root, event.currentTarget.getAttribute('aria-expanded') !== 'true');
    });
    root.querySelector('.portal-v2-map__canvas')?.addEventListener('click', (event) => {
      handleMapCanvasClick(root, event);
    });
    const searchInput = root.querySelector('[data-v2-region-search]');
    const coastTabs = Array.from(root.querySelectorAll('[data-coast-tab]'));
    let activeCoastId = '';
    const directoryList = root.querySelector('.portal-v2-region-list');
    const directoryGroups = root.querySelector('.portal-v2-region-list__groups');
    const applyRegionFilter = () => {
      const visibleCount = filterRegionControls(root, searchInput?.value || '', activeCoastId);
      directoryList?.classList.toggle('is-all-terminals', !activeCoastId);
      updateTerminalCount(root, visibleCount);
      return visibleCount;
    };
    root.querySelector('[data-v2-map-reset]')?.addEventListener('click', () => {
      activeCoastId = '';
      coastTabs.forEach((tab) => {
        const isSelected = !tab.dataset.coastTab;
        tab.setAttribute('aria-selected', String(isSelected));
        tab.tabIndex = isSelected ? 0 : -1;
      });
      applyRegionFilter();
      if (directoryGroups) directoryGroups.scrollTop = 0;
      toggleMapZoom(root);
      setMapCoastView(root);
      renderMapTerminals(root, []);
      setTerminalSelectionState(root, false);
    });
    coastTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        activeCoastId = tab.dataset.coastTab || '';
        coastTabs.forEach((item) => {
          const isSelected = item === tab;
          item.setAttribute('aria-selected', String(isSelected));
          item.tabIndex = isSelected ? 0 : -1;
        });
        applyRegionFilter();
        if (directoryGroups) directoryGroups.scrollTop = 0;
        renderMapTerminals(root, []);
        setTerminalSelectionState(root, false);
        setMapCoastView(root, activeCoastId);
      });
    });
    searchInput?.addEventListener('input', applyRegionFilter);
    coastTabs.forEach((tab) => {
      const isSelected = !tab.dataset.coastTab;
      tab.setAttribute('aria-selected', String(isSelected));
      tab.tabIndex = isSelected ? 0 : -1;
    });
    applyRegionFilter();
    renderMapTerminals(root, []);
    setTerminalSelectionState(root, false);
    setMapCoastView(root);
  }

  // Approximate preview coordinates ONLY for directory entries without source coordinates.
  // Keep PORTAL_DATA untouched; replace these with confirmed coordinates when available.
  const directoryPreviewCoordinates = Object.freeze({
    'gunsan-coastal': [35.977, 126.618], 'gunsan-international': [35.976, 126.615],
    // Daecheon terminal building and Ocheon nearby harbor reference (approximate).
    'boryeong-coastal': [36.3269901, 126.5115509], 'boryeong-ocheon': [36.43931258, 126.5207655],
    'wando-jindo': [34.385, 126.132], 'wando-ttangkkeut': [34.299, 126.523],
    'wando-coastal': [34.3167, 126.7614], 'yeosu-nokdong': [34.525, 127.135],
    'yeosu-narodo': [34.467, 127.455], 'yeosu-geomundo': [34.027, 127.307],
    'tongyeong-samcheonpo': [34.925, 128.069], 'tongyeong-coastal': [34.839, 128.423],
    'donghae-sokcho': [38.211, 128.592], 'donghae-international': [37.494, 129.135],
    // Pohang: coastal terminal address / Yeongilman port address reference anchors.
    'pohang-coastal': [36.051539, 129.378851], 'pohang-international': [36.109099, 129.434595],
    'pohang-ulleung-sadong': [37.459, 130.871],
    // Jeju port: keep the international terminal slightly east of the coastal terminal
    // but closer to the shoreline in the zoomed Jeju view. Approximate preview anchors only.
    'jeju-coastal': [33.524, 126.537], 'jeju-intl': [33.5278, 126.5482],
    'jeju-seogwipo': [33.232, 126.479]
  });
  // Display-only inset positions for offshore terminals in the nationwide preview map.
  // Keeps islands visually connected while avoiding excessive empty sea area.
  const directoryPreviewDisplayPositions = Object.freeze({
    'pohang-ulleung-dodong': [81.8, 31.8],
    'pohang-ulleung-sadong': [82.8, 33.7],
    'pohang-ulleung-jeodong': [83.7, 30.8]
  });


  function getDirectoryPreviewPosition(entry, useNationalInset = true) {
    const isUlleung = entry?.terminalId?.startsWith('pohang-ulleung-');
    const override = (useNationalInset || !isUlleung) && directoryPreviewDisplayPositions[entry?.terminalId];
    if (override) {
      return {
        x: override[0] * koreaMapBounds.width / 100,
        y: override[1] * koreaMapBounds.height / 100
      };
    }
    // Address-verified Wando terminal map anchor (OSM way 532646597).
    const wandoAnchor = entry?.terminalId === 'wando-coastal' ? { lat: 34.3167, lng: 126.7614 } : null;
    // Checked terminal reference coordinates, in both nationwide and coast views.
    const islandAnchors = {
      'mokpo-heuksando': { lat: 34.68444, lng: 125.44234 },
      'mokpo-hongdo': { lat: 34.68285, lng: 125.19268 }
    };
    const coords = wandoAnchor || islandAnchors[entry?.terminalId] || entry?.terminal?.coords || (directoryPreviewCoordinates[entry?.terminalId] && {
      lat: directoryPreviewCoordinates[entry.terminalId][0],
      lng: directoryPreviewCoordinates[entry.terminalId][1]
    });
    const projected = coords && projectTerminalCoordinate(coords);
    return projected && {
      x: projected.x * koreaMapBounds.width / 100,
      y: projected.y * koreaMapBounds.height / 100
    };
  }

  // Preview-only regional weather roller. Only the terminal/status pair rotates.
  function initNationalWeatherRoll(root) {
    const list = root.querySelector('.portal-v2-national-weather-list');
    if (!list || list.dataset.rollInitialized) return;
    const rows = Array.from(list.querySelectorAll('.portal-v2-weather-roll')).map(roll => ({
      faces: Array.from(roll.querySelectorAll('.portal-v2-weather-roll-face')), index: 0
    })).filter(row => row.faces.length > 1);
    if (!rows.length) return;
    list.dataset.rollInitialized = 'true';
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let busy = false;
    function syncMotion() {
      rows.forEach(row => row.faces.forEach((face, index) => {
        if (motion.matches || index === row.index) face.removeAttribute('aria-hidden');
        else face.setAttribute('aria-hidden', 'true');
      }));
    }
    async function advance() {
      if (busy || !list.getClientRects().length) return;
      busy = true;
      try {
        await Promise.all(rows.map(async row => {
          const outgoing = row.faces[row.index];
          const nextIndex = (row.index + 1) % row.faces.length;
          const incoming = row.faces[nextIndex];
          const animated = !motion.matches && typeof outgoing.animate === 'function';
          if (animated) {
            await outgoing.animate([{transform:'rotateX(0deg)',opacity:1},
              {transform:'rotateX(90deg)',opacity:0}], {duration:260,easing:'ease-in',fill:'forwards'}).finished.catch(() => {});
          }
          outgoing.setAttribute('aria-hidden','true');
          outgoing.getAnimations?.().forEach(animation => animation.cancel());
          incoming.removeAttribute('aria-hidden');
          row.index = nextIndex;
          if (animated) {
            await incoming.animate([{transform:'rotateX(-90deg)',opacity:0},
              {transform:'rotateX(0deg)',opacity:1}], {duration:300,easing:'ease-out'}).finished.catch(() => {});
          }
        }));
      } finally { busy = false; syncMotion(); }
    }
    syncMotion();
    motion.addEventListener?.('change', syncMotion);
    window.setInterval(() => {
      if (!motion.matches && !document.hidden && !list.matches(':hover, :focus-within')) advance();
    }, 4000);
  }

  // External links verified against IPA/BPA public information, 2026-11-30.
  // Coordinates are approximate map-preview anchors; not navigation data.
  const externalTerminals = Object.freeze({
  "incheon-coastal": {
    "region": "incheon",
    "coast": "west",
    "label": "인천(연안)",
    "name": "인천항 연안여객터미널",
    "address": "인천광역시 제물포구 연안부두로 70",
    "phone": "1599-5985",
    "agency": "인천항만공사",
    "href": "https://www.icpa.or.kr/icferry/content/view.do?contentKey=213&menuKey=1184",
    "coords": {
      "lat": 37.454,
      "lng": 126.601
    }
  },
  "incheon-international": {
    "region": "incheon",
    "coast": "west",
    "label": "인천(국제)",
    "name": "인천항 국제여객터미널",
    "address": "인천광역시 연수구 국제항만대로326번길 57",
    "phone": "032-570-6114",
    "agency": "인천항만공사",
    "href": "https://www.icpa.or.kr/icferry/content/view.do?contentKey=35&menuKey=20",
    "coords": {
      "lat": 37.425,
      "lng": 126.594
    }
  },
  "busan-coastal": {
    "region": "busan",
    "coast": "south",
    "label": "부산(연안)",
    "name": "부산항 연안여객터미널",
    "address": "부산광역시 중구 충장대로 24",
    "phone": "051-400-3138",
    "agency": "부산항만공사",
    "href": "https://www.busanpa.com/bpt/index.bpa?menuCd=DOM_000000403001000000",
    "coords": {
      "lat": 35.102,
      "lng": 129.039
    },
    "notice": "부산항만공사 안내(2026.11.30 확인) 기준 연안여객선 운항이 잠정 중단되었습니다. 운항 재개 여부는 공식 홈페이지에서 확인해 주세요.",
    "noticeHref": "https://www.busanpa.com/index.bpa?menuCd=DOM_000000403002000000"
  },
  "busan-international": {
    "region": "busan",
    "coast": "south",
    "label": "부산(국제)",
    "name": "부산항 국제여객터미널",
    "address": "부산광역시 동구 충장대로 206",
    "phone": "051-400-1200",
    "agency": "부산항만공사",
    "href": "https://www.busanpa.com/bpg/index.bpa?menuCd=DOM_000000401000000000",
    "coords": {
      "lat": 35.117,
      "lng": 129.048
    }
  }
});

  function init(root, portalData = {}, registry = [], weatherData = {}) {
    if (!root) return;
    initTerminalHomepageNotice(root);
    initNationalWeatherRoll(root);
    const viewport = root.querySelector('[data-v2-map-viewport]');
    if (!viewport) { initLegacy(root, portalData, registry, weatherData); return; }
    initQuickMenu(root);
    initHelpQuestionWheel(root);
    const map = root.querySelector('#portal-v2-region-map');
    const svg = viewport.querySelector('[data-v2-map-svg] svg');
    const layer = viewport.querySelector('[data-v2-terminal-markers]');
    const leaders = viewport.querySelector('[data-v2-map-leaders]');
    if (!map || !svg || !layer || !leaders) return;
    const tabs = Array.from(root.querySelectorAll('[data-coast-tab]'));
    const controls = Array.from(root.querySelectorAll('.portal-v2-region-list [data-terminal-id]'));
    const search = root.querySelector('[data-v2-region-search]');
    const directory = root.querySelector('.portal-v2-region-list');
    const groups = root.querySelector('.portal-v2-region-list__groups');
    const allTerminalGrid = root.querySelector('[data-all-terminal-grid]');
    const originalControlParents = new Map(controls.map(control => [control, control.parentElement]));
    const image = root.querySelector('[data-v2-region-image]');
    const defaultImage = image?.getAttribute('src');
    const defaultAlt = image?.alt || '';
    const views = new Map();
    const getView = id => {
      if (!views.has(id)) views.set(id, buildRegionView(id, portalData, registry, weatherData));
      return views.get(id);
    };
    const entries = controls.map(control => {
      const { regionId, terminalId, coastId } = control.dataset;
      const external = externalTerminals[terminalId];
      const view = external ? { regionName: regionId === 'incheon' ? '인천' : '부산', mapTerminals: [] } : getView(regionId);
      const terminal = external || view.mapTerminals.find(item => item.id === terminalId);
      const label = control.querySelector('.terminal-directory-card__name')?.textContent.trim() || control.textContent.trim();
      control.dataset.searchTerms = [label, view.regionName, terminal?.name, terminal?.address].filter(Boolean).join(' ');
      const previewPosition = getDirectoryPreviewPosition({ terminalId, terminal });
      const coastPosition = getDirectoryPreviewPosition({ terminalId, terminal }, false) || previewPosition;
      return { control, regionId, terminalId, coastId, view, terminal, label, external,
        point: previewPosition && [previewPosition.x, previewPosition.y],
        coastPoint: coastPosition && [coastPosition.x, coastPosition.y] };
    });
    let coast = '';
    let selected = null;
    let visible = [];
    let camera = null;
    let zoomStep = 0;
    const zoomFactors = [0.8, 1, 1.22, 1.48, 1.8];
    let frame = 0;
    let lastSize = '';
    let markers = [];
    const ns = 'http://www.w3.org/2000/svg';
    const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));
    const overlaps = (a,b,pad=0) => a.x < b.x+b.w+pad && a.x+a.w+pad > b.x && a.y < b.y+b.h+pad && a.y+a.h+pad > b.y;
    const size = () => ({ w: viewport.clientWidth, h: viewport.clientHeight });
    // Nearby domestic/international terminal pairs share the domestic anchor.
    const sharedPorts = new Map([
      ['gunsan-coastal', 'gunsan-coastal'], ['gunsan-international', 'gunsan-coastal'],
      ['mokpo-coastal', 'mokpo-coastal'], ['mokpo-international', 'mokpo-coastal']
    ]);
    const sharedKey = entry => sharedPorts.get(entry?.terminalId) || '';
    const anchorEntry = entry => entries.find(e => e.terminalId === sharedKey(entry)) || entry;
    const displayPoint = entry => {
      const anchor = anchorEntry(entry);
      return (coast === 'east' ? anchor.coastPoint : anchor.point) || anchor.point || entry.point;
    };
    // The SVG and interactive buttons use the same projected coordinate system.
    // Fit only the active coast; selecting a terminal never creates another zoom level.
    function targetCamera(w, h) {
      const ratio = w / h;
      const points = entries.filter(e => e.point && (!coast || e.coastId === coast)).map(displayPoint);
      // Fit the mainland and Jeju, not the offshore terminal extremes.
      // Bounds measured from the main land shapes in the existing 720 x 684 SVG.
      let x = 302, y = 337, width = 530, height = 827;
      if (coast && points.length) {
        const xs = points.map(p=>p[0]), ys = points.map(p=>p[1]);
        const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
        x = (minX + maxX) / 2;
        y = (minY + maxY) / 2;
        width = Math.max(coast === 'jeju' ? 155 : 230, (maxX - minX) * 1.48 + 70);
        height = Math.max(coast === 'jeju' ? 140 : 230, (maxY - minY) * 1.30 + 65);
      }
      width = Math.max(width, height * ratio);
      height = width / ratio;
      const factor=zoomFactors[zoomStep+1];
      width/=factor;height/=factor;
      return { x: x - width / 2, y: y - height / 2, w: width, h: height };
    }
    function makeMarkers() {
      layer.replaceChildren();
      const available = visible.filter(e=>displayPoint(e));
      const owners = new Map();
      for (const entry of available) {
        const key = sharedKey(entry);
        if (key && (!owners.has(key) || entry.terminalId === key)) owners.set(key, entry);
      }
      // Nationwide: one control per physical marker. Search results still retain
      // the matching terminal, even if only the international terminal matches.
      markers = available.filter(e=>coast || !sharedKey(e) || owners.get(sharedKey(e)) === e).map(entry => {
        const button = root.ownerDocument.createElement('button');
        button.type = 'button';
        button.className = 'portal-terminal-map-pin';
        button.dataset.terminalId = entry.terminalId;
        button.setAttribute('aria-label', entry.terminal?.name || entry.label);
        button.setAttribute('aria-pressed', String(selected?.terminalId === entry.terminalId));
        const key = sharedKey(entry);
        const ownsDot = !key || owners.get(key) === entry;
        if (key) {
          button.dataset.sharedMarkerGroup = key;
          button.classList.add(ownsDot ? 'is-shared-anchor-primary' : 'is-shared-label-only');
        }
        const label = root.ownerDocument.createElement('span'); label.className='portal-terminal-map-pin__label'; label.textContent=entry.label;
        label.setAttribute('aria-hidden','true');
        if (ownsDot) {
          const dot = root.ownerDocument.createElement('i'); dot.setAttribute('aria-hidden','true');
          button.append(dot);
        }
        if (!coast && key && available.filter(e=>sharedKey(e)===key).length>1) {
          label.textContent = entry.label.replace(/\([^)]*\)$/, '(연안·국제)');
          button.setAttribute('aria-label', label.textContent);
        }
        button.append(label);
        button.addEventListener('click', () => select(entry, true));
        layer.append(button);
        return { entry, button, label, key, ownsDot };
      });
    }
    function line(x1,y1,x2,y2) {
      const el = root.ownerDocument.createElementNS(ns,'line');
      Object.entries({x1,y1,x2,y2}).forEach(([k,v])=>el.setAttribute(k,v.toFixed(1)));
      leaders.append(el);
      return el;
    }
    function draw(box, final = true) {
      const {w,h}=size(); if (!w || !h) return;
      svg.setAttribute('viewBox', `${box.x} ${box.y} ${box.w} ${box.h}`);
      leaders.setAttribute('viewBox',`0 0 ${w} ${h}`);
      leaders.replaceChildren();
      const pinGap = coast ? 24 : 19;
      const placed = [];
      const activeMarkers=markers.filter(m=>{
        const [gx,gy]=displayPoint(m.entry);
        const x=(gx-box.x)*w/box.w,y=(gy-box.y)*h/box.h;
        const show=zoomStep<=0 || (x>=12&&x<=w-12&&y>=12&&y<=h-12);
        m.button.hidden=!show;return show;
      });
      // Keep adjacent Jeju and Pohang port pins in their reference-map direction.
      // A minimal screen-space separation preserves distinct, clickable markers.
      const portPair = new Map();
      if (coast === 'jeju' || coast === 'east') {
        const ids = coast === 'jeju' ? ['jeju-coastal','jeju-intl'] : ['pohang-coastal','pohang-international'];
        const a = activeMarkers.find(m => m.entry.terminalId === ids[0]);
        const b = activeMarkers.find(m => m.entry.terminalId === ids[1]);
        if (a && b) {
          const screenPoint = m => { const [x,y]=displayPoint(m.entry); return {x:(x-box.x)*w/box.w,y:(y-box.y)*h/box.h}; };
          const p = screenPoint(a), q = screenPoint(b);
          if (coast === 'jeju') {
            // Keep the two Jeju port pins distinct without leaving a visible connector line between them.
            // The international marker sits slightly lower so it feels attached to the coast line.
            const centerX = (p.x + q.x) / 2;
            portPair.set(a,{x:centerX-8,y:p.y});
            portPair.set(b,{x:centerX+8,y:p.y+2});
          } else {
            const dx = q.x-p.x, dy = q.y-p.y;
            const distance = Math.hypot(dx,dy);
            const pairGap = 18;
            if (distance > 0 && distance < pairGap) {
              const extra = (pairGap-distance)/2 + .1;
              portPair.set(a,{x:p.x-dx/distance*extra,y:p.y-dy/distance*extra});
              portPair.set(b,{x:q.x+dx/distance*extra,y:q.y+dy/distance*extra});
            }
          }
        }
      }
      // Displace overlapping pins minimally, joining them to their geographic anchors.
      const pohangPortIds = new Set(['pohang-coastal','pohang-international']);
      const jejuPortIds = new Set(['jeju-coastal','jeju-intl']);
      const islandIds = new Set(['mokpo-heuksando','mokpo-hongdo']);
      const separation = (m,p) => islandIds.has(m.entry.terminalId) && islandIds.has(p.id) ? (coast ? 12 : 9) : coast === 'jeju' && jejuPortIds.has(m.entry.terminalId) && jejuPortIds.has(p.id) ? 16 : coast === 'east' && pohangPortIds.has(m.entry.terminalId) && pohangPortIds.has(p.id) ? 18 : pinGap;
      const sharedPositions = new Map();
      for (const m of activeMarkers.filter(m=>m.ownsDot)) {
        const [gx,gy]=displayPoint(m.entry);
        const ax=(gx-box.x)*w/box.w, ay=(gy-box.y)*h/box.h;
        const edge = coast ? 12 : 24;
        const pairPosition=portPair.get(m);
        const origin={x:clamp(pairPosition?.x ?? ax,edge,w-edge),y:clamp(pairPosition?.y ?? ay,edge,h-edge)};
        let best=origin;
        if (placed.some(p=>Math.hypot(p.x-best.x,p.y-best.y)<separation(m,p))) {
          outer: for (let r=7;r<=90;r+=7) {
            for (let i=0;i<16;i++) {
              const a=i*Math.PI/8;
              const p={x:origin.x+Math.cos(a)*r,y:origin.y+Math.sin(a)*r};
              if(p.x<edge||p.x>w-edge||p.y<edge||p.y>h-edge) continue;
              if(placed.every(q=>Math.hypot(q.x-p.x,q.y-p.y)>=separation(m,q))){best=p;break outer;}
            }
          }
        }
        m.x=best.x;m.y=best.y;placed.push({...best,id:m.entry.terminalId,marker:m});
        if (m.key) sharedPositions.set(m.key,best);
        m.button.style.left=`${best.x}px`;m.button.style.top=`${best.y}px`;
        // Keep displaced pins separate: only draw marker-to-label leaders in coast views.
      }
      for (const m of activeMarkers.filter(m=>!m.ownsDot)) {
        const position=sharedPositions.get(m.key);
        if (!position) continue;
        m.x=position.x;m.y=position.y;
        m.button.style.left=`${m.x}px`;m.button.style.top=`${m.y}px`;
      }
      if(!final) return;
      // Use the projected SVG land silhouette to keep labels over water, not land.
      // The integral mask makes rectangle-overlap queries inexpensive.
      const step=2, mw=Math.ceil(w/step), mh=Math.ceil(h/step);
      const mask=root.ownerDocument.createElement('canvas');
      mask.width=mw; mask.height=mh;
      const ctx=mask.getContext('2d',{willReadFrequently:true});
      let integral=null;
      if(ctx && typeof Path2D==='function') {
        ctx.setTransform(w/box.w/step,0,0,h/box.h/step,-box.x*w/box.w/step,-box.y*h/box.h/step);
        ctx.fillStyle='#000';
        svg.querySelectorAll('.korea-region').forEach(path=>ctx.fill(new Path2D(path.getAttribute('d')),'evenodd'));
        const pixels=ctx.getImageData(0,0,mw,mh).data;
        integral=new Uint32Array((mw+1)*(mh+1));
        for(let y=0;y<mh;y++) {
          let row=0;
          for(let x=0;x<mw;x++) {
            row+=pixels[(y*mw+x)*4+3]>30 ? 1 : 0;
            integral[(y+1)*(mw+1)+x+1]=integral[y*(mw+1)+x+1]+row;
          }
        }
      }
      function landOverlap(r) {
        if(!integral) return 0;
        const x0=clamp(Math.floor((r.x-2)/step),0,mw), y0=clamp(Math.floor((r.y-2)/step),0,mh);
        const x1=clamp(Math.ceil((r.x+r.w+2)/step),0,mw), y1=clamp(Math.ceil((r.y+r.h+2)/step),0,mh);
        const stride=mw+1;
        return integral[y1*stride+x1]-integral[y0*stride+x1]-integral[y1*stride+x0]+integral[y0*stride+x0];
      }
      const pinBoxes=placed.map(p=>({x:p.x-10,y:p.y-10,w:20,h:20,marker:p.marker}));
      const labelBoxes=[];
      const viewportRect=viewport.getBoundingClientRect();
      root.querySelectorAll('.portal-terminal-map-tools, [data-v2-map-home]').forEach(control=>{
        const rect=control.getBoundingClientRect();
        if(rect.width && rect.height) labelBoxes.push({x:rect.left-viewportRect.left,y:rect.top-viewportRect.top,w:rect.width,h:rect.height});
      });
      // Evaluate the four sides of each pin. Leaders attach to the middle of
      // a label edge, not its nearest corner. Prefer short, straight leaders.
      const intersectsRect=(a,b,r,pad=0)=>{
        let lo=0,hi=1;
        for(const [v,d,min,max] of [[a.x,b.x-a.x,r.x-pad,r.x+r.w+pad],[a.y,b.y-a.y,r.y-pad,r.y+r.h+pad]]){
          if(Math.abs(d)<.0001){if(v<min||v>max)return false;continue;}
          const t1=(min-v)/d,t2=(max-v)/d;
          lo=Math.max(lo,Math.min(t1,t2));hi=Math.min(hi,Math.max(t1,t2));
          if(lo>hi)return false;
        }
        return true;
      };
      const cross=(a,b,c,d)=>{
        const side=(p,q,r)=>(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x);
        return side(a,b,c)*side(a,b,d)<0 && side(c,d,a)*side(c,d,b)<0;
      };
      const eastLabelPreferences = {
        'donghae-sokcho': { preferredSide: 'right', preferredGaps: [30, 42, 56], preferredShifts: [-16, -22, -28, -10] },
        'donghae-international': { preferredSide: 'right', preferredGaps: [26, 34, 42], preferredShifts: [-14, -20, -8, -26] }
      };
      // South-coast label vectors (screen pixels), following the annotated reference.
      // The label's top edge attaches to the leader; anchors and camera are unchanged.
      const southLabelVectors = {
        'wando-coastal': [-42, 40],
        'yeosu-nokdong': [3, 27],
        'yeosu-narodo': [17, 25],
        'yeosu-geomundo': [10, 44],
        'tongyeong-samcheonpo': [-3, 28],
        'tongyeong-coastal': [27, 23]
      };
      // Keep neighboring west-coast labels in visually distinct pairs.
      // A common right edge and a 6px internal gap apply to all three pairs.
      const westTargets = new Map();
      const westGroupKeys = new Map();
      const westPairs = [
        { ids:['boryeong-ocheon','boryeong-coastal'], left:40, dy:-12 },
        { ids:['gunsan-coastal','gunsan-international'], left:42, dy:8 },
        { ids:['mokpo-coastal','mokpo-international'], left:48, dy:-32 }
      ];
      if (coast==='west') for (const pair of westPairs) {
        const ms=pair.ids.map(id=>activeMarkers.find(m=>m.entry.terminalId===id));
        if (ms.some(m=>!m)) continue;
        const [a,b]=ms;
        const ah=Math.max(a.label.offsetHeight,18), bh=Math.max(b.label.offsetHeight,18);
        const center=(a.y+b.y)/2+pair.dy;
        const edge=Math.min(a.x,b.x)-pair.left;
        westTargets.set(a.entry.terminalId,[edge-a.x,center-3-ah/2-a.y]);
        westTargets.set(b.entry.terminalId,[edge-b.x,center+3+bh/2-b.y]);
        pair.ids.forEach(id=>westGroupKeys.set(id,pair.ids[0]));
      }
      const westIslandVectors = {
        'mokpo-heuksando': [-26, 32],
        'wando-jindo': [-28, 28]
      };
      const candidates=activeMarkers.map(m=>{
        const lw=Math.max(m.label.offsetWidth,44), lh=Math.max(m.label.offsetHeight,18);
        const result=[];
        const jejuDirection=coast==='jeju' && jejuPortIds.has(m.entry.terminalId) ? (m.entry.terminalId==='jeju-coastal'?-1:1) : 0;
        const eastPreference = coast === 'east' ? eastLabelPreferences[m.entry.terminalId] : null;
        const southVector = coast==='south' ? southLabelVectors[m.entry.terminalId] : null;
        const westVector = westTargets.get(m.entry.terminalId);
        const westIslandVector = coast==='west' ? westIslandVectors[m.entry.terminalId] : null;
        const sharedDirection = coast==='west' && m.key && activeMarkers.some(other=>other!==m&&other.key===m.key) ? (m.entry.terminalId===m.key?-1:1) : 0;
        const add=(side,gap,shift)=>{
          let x,y;
          if(side==='right'||side==='left'){
            x=side==='right'?m.x+gap:m.x-gap-lw;y=m.y-lh/2+shift;
          }else{
            x=m.x-lw/2+shift;y=side==='bottom'?m.y+gap:m.y-gap-lh;
          }
          const r={x,y,w:lw,h:lh};
          if(x<6||y<6||x+lw>w-6||y+lh>h-6)return;
          if(pinBoxes.some(p=>overlaps(p,r,2))||labelBoxes.some(p=>overlaps(p,r,5)))return;
          const tip={x:side==='right'?x:side==='left'?x+lw:x+lw/2-(side==='top'?jejuDirection*lw*.25:0),y:side==='bottom'?y:side==='top'?y+lh:y+lh/2};
          if(pinBoxes.some(p=>p.marker!==m&&!(m.key&&m.key===p.marker.key)&&intersectsRect(m,tip,p,1))||labelBoxes.some(p=>intersectsRect(m,tip,p,3)))return;
          const covered=landOverlap(r)*step*step/(lw*lh);
          const dist=Math.hypot(tip.x-m.x,tip.y-m.y);
          // Water is preferred, but a short, readable connection takes priority
          // over moving a label far across the map to avoid a tiny island.
          let score=dist*1.65+Math.abs(shift)*.95+Math.max(0,covered)*62+Math.max(0,dist-36)*1.5;
          // Southern coast: prefer a little more breathing room around the pins.
          if (coast === 'south') score += Math.max(0, 26 - dist) * 5;
          if(coast==='east' && m.entry.terminalId!=='pohang-ulleung-sadong' && side!=='right')score+=12;
          if(m.entry.terminalId==='pohang-ulleung-sadong' && side==='bottom')score-=3;
          if (eastPreference) {
            if (side === eastPreference.preferredSide) {
              const gapPenalty = Math.min(...eastPreference.preferredGaps.map(value => Math.abs(gap - value)));
              const shiftPenalty = Math.min(...eastPreference.preferredShifts.map(value => Math.abs(shift - value)));
              score -= 42;
              score += gapPenalty * 0.7 + shiftPenalty * 1.6;
            } else {
              score += 120;
            }
          }
          // Jeju port pair: fan labels out above the coast, left and right.
          if(jejuDirection) {
            score+=side==='top' ? Math.abs(shift-jejuDirection*(lw/2+8))*3+Math.abs(gap-16)*1.5 : 450;
          }
          // Seogwipo: keep its label directly below the pin with a slightly longer leader.
          if (coast === 'jeju' && m.entry.terminalId === 'jeju-seogwipo') {
            score = Math.max(0, covered)*35 + Math.hypot(tip.x-m.x, tip.y-m.y-22)*7 + (side==='bottom'?0:120);
          }
          // Match the requested downward vectors while keeping collision checks active.
          if (southVector) {
            const dx=tip.x-m.x, dy=tip.y-m.y;
            score = Math.max(0, covered)*35 + Math.hypot(dx-southVector[0],dy-southVector[1])*7 + (side==='bottom'?0:110);
          }
          // West-coast stacked labels: push them farther left and keep the leader
          // angle slightly diagonal rather than almost horizontal.
          if (westVector) {
            const dx=tip.x-m.x, dy=tip.y-m.y;
            score = Math.max(0, covered)*35 + Math.hypot(dx-westVector[0],dy-westVector[1])*7 + (side==='left'?0:120);
          }
          // Fan each shared port's labels toward the open sea, one above and one below.
          if(sharedDirection && !westVector) {
            score += side==='left' ? Math.abs(shift-sharedDirection*23)*4+Math.abs(gap-24)*2 : 160;
          }
          if(coast==='west' && islandIds.has(m.entry.terminalId)) {
            const preferred = m.entry.terminalId==='mokpo-hongdo'?'left':'right';
            if(side!==preferred) score+=16;
          }
          // Move these two labels toward the southwest, leaving pins untouched.
          if (westIslandVector) {
            const [dx,dy]=westIslandVector;
            score = Math.max(0,covered)*35 + Math.hypot(tip.x-m.x-dx,tip.y-m.y-dy)*7 + (side==='bottom'?0:120);
          }
          result.push({m,r,tip,score});
        };
        if (southVector) {
          const [dx,dy]=southVector;
          for(const gapDelta of [0,-4,4,-8,8,-12,12,20,30]) {
            for(const shiftDelta of [0,-4,4,-8,8,-12,12,-20,20]) {
              add('bottom', Math.max(12,dy+gapDelta), dx+shiftDelta);
            }
          }
        }
        if (westVector) {
          const [dx,dy]=westVector;
          for (const gap of [Math.abs(dx),Math.abs(dx)-8,Math.abs(dx)+8,Math.abs(dx)+16,Math.abs(dx)-16]) {
            for (const shift of [dy, dy-4, dy+4, dy-8, dy+8, dy-16, dy+16]) {
              add('left', Math.max(16, gap), shift);
            }
          }
        }
        for(const side of ['right','left','top','bottom'])for(const gap of [12,16,22,30,42,56,74,96])for(const shift of [0,-6,6,-12,12,-20,20,-30,30,-44,44,-60,60])add(side,gap,shift);
        if(westIslandVector)for(const dg of [0,-4,4,-8,8])for(const ds of [0,-4,4,-8,8,-16,16])add('bottom',westIslandVector[1]+dg,westIslandVector[0]+ds);
        if(jejuDirection)for(const gap of [14,16,18,22,30])for(const offset of [0,5,8,12,16])add('top',gap,jejuDirection*(lw/2+offset));
        if(sharedDirection)for(const gap of [16,20,24,30,42])for(const offset of [18,23,28,34,42])add('left',gap,sharedDirection*offset);
        result.sort((a,b)=>a.score-b.score);
        if(!result.length){
          // Keep the label on screen even in unusually narrow viewports.
          const r={x:clamp(m.x+12,6,w-lw-6),y:clamp(m.y-lh/2,6,h-lh-6),w:lw,h:lh};
          result.push({m,r,tip:{x:r.x,y:r.y+lh/2},score:1000});
        }
        return result.slice(0,90);
      });
      // Place constrained pins first and look ahead across the whole coast,
      // avoiding label/leader collisions instead of greedily stacking labels.
      const ordered=[...candidates].sort((a,b)=>a.length-b.length);
      let beam=[{items:[],score:0}];
      for(const choices of ordered){
        if(!coast){beam[0].items.push(choices[0]);continue;}
        const next=[];
        for(const state of beam)for(const c of choices){
          let penalty=0;
          for(const p of state.items){
            if(overlaps(p.r,c.r,5))penalty+=10000;
            const pg=westGroupKeys.get(p.m.entry.terminalId), cg=westGroupKeys.get(c.m.entry.terminalId);
            if(pg && pg===cg) {
              const upper=p.m.entry.terminalId===pg?p:c, lower=upper===p?c:p;
              penalty+=Math.abs(lower.r.y-upper.r.y-upper.r.h-6)*9;
              penalty+=Math.abs((upper.r.x+upper.r.w)-(lower.r.x+lower.r.w))*5;
            } else if(pg && cg && pg!==cg) {
              const gap=Math.max(p.r.y-c.r.y-c.r.h,c.r.y-p.r.y-p.r.h);
              // Separate groups vertically more than labels within a group.
              penalty+=Math.max(0,18-gap)*8;
            }
            if(intersectsRect(c.m,c.tip,p.r,3)||intersectsRect(p.m,p.tip,c.r,3))penalty+=2000;
            if(cross(c.m,c.tip,p.m,p.tip))penalty+=1000;
          }
          next.push({items:[...state.items,c],score:state.score+c.score+penalty});
        }
        next.sort((a,b)=>a.score-b.score);beam=next.slice(0,28);
      }
      for(const {m,r,tip} of beam[0]?.items||[]){
        m.label.style.left=`${r.x-m.x+12}px`;
        m.label.style.top=`${r.y-m.y+12}px`;
        if(coast){
          const el=line(m.x,m.y,tip.x,tip.y);
          el.classList.add('portal-terminal-map-label-leader');
          el.dataset.terminalId=m.entry.terminalId;
          el.classList.toggle('is-selected',selected?.terminalId===m.entry.terminalId);
        }
      }
    }
    function renderMap(animate=false) {
      const {w,h}=size(); if(!w||!h) return;
      lastSize=`${w}x${h}`;
      const target=targetCamera(w,h);
      const plus=root.querySelector('[data-v2-map-zoom="in"]');
      const minus=root.querySelector('[data-v2-map-zoom="out"]');
      const reset=root.querySelector('[data-v2-map-reset]');
      if(plus)plus.disabled=zoomStep>=3;
      if(minus)minus.disabled=zoomStep<=-1;
      if(reset)reset.disabled=!coast&&!selected&&!search?.value.trim()&&zoomStep===0;
      if(frame) window.cancelAnimationFrame(frame);
      frame=0;
      const previous=camera;
      if(!animate||!previous||reducedMotion()){
        camera=target;draw(camera);map.classList.remove('is-map-moving');return;
      }
      const start=performance.now(),duration=380;
      // Move the map alone. Resolve pin collisions and label leaders only at
      // the final camera, so intermediate layouts never flash on screen.
      map.classList.add('is-map-moving');
      function tick(now){
        const p=Math.min(1,(now-start)/duration), k=1-Math.pow(1-p,3);
        camera=Object.fromEntries(['x','y','w','h'].map(key=>[key,previous[key]+(target[key]-previous[key])*k]));
        if(p<1){
          svg.setAttribute('viewBox', `${camera.x} ${camera.y} ${camera.w} ${camera.h}`);
          frame=window.requestAnimationFrame(tick);
        } else {
          frame=0;camera=target;draw(camera);map.classList.remove('is-map-moving');
        }
      }
      frame=window.requestAnimationFrame(tick);
    }
    function refreshPressed(){
      entries.forEach(e=>e.control.setAttribute('aria-pressed',String(selected?.terminalId===e.terminalId)));
      markers.forEach(m=>{
        m.button.setAttribute('aria-pressed',String(selected?.terminalId===m.entry.terminalId));
        m.button.classList.toggle('is-shared-selected-anchor', Boolean(m.key && m.ownsDot && m.key===sharedKey(selected)));
      });
      leaders.querySelectorAll('.portal-terminal-map-label-leader').forEach(el=>el.classList.toggle('is-selected',selected?.terminalId===el.dataset.terminalId));
    }
    function setExternalDetail(entry = null) {
      const external = entry?.external;
      const summary = root.querySelector('.portal-v2-summary');
      const panel = root.querySelector('[data-v2-external-info]');
      summary?.classList.toggle('is-external-terminal', Boolean(external));
      if (panel) panel.hidden = !external;
      for (const link of root.querySelectorAll('[data-v2-region-link], [data-v2-map-home]')) {
        if (external) {
          link.href = external.href;
          link.dataset.v2ExternalLink = 'true';
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.setAttribute('aria-label', `${external.name} 공식 홈페이지 (새 창)`);
          const label = link.querySelector('span'); if (label) label.textContent = '공식 홈페이지';
        } else if (link.dataset.v2ExternalLink === 'true') {
          delete link.dataset.v2ExternalLink;
          link.removeAttribute('target'); link.removeAttribute('rel');
          link.setAttribute('href', 'terminal/map.html');
          link.setAttribute('aria-label', '선택한 터미널 홈페이지');
          const label = link.querySelector('span'); if (label) label.textContent = '터미널 홈페이지';
        }
      }
      if (!external) return;
      setTerminalSelectionState(root, true);
      setText(root, '[data-v2-terminal-name]', external.name);
      setText(root, '[data-v2-terminal-address]', external.address);
      setText(root, '[data-v2-contact-value]', external.phone);
      setText(root, '[data-v2-external-agency]', `연계기관: ${external.agency}`);
      const link = panel?.querySelector('[data-v2-external-link]');
      if (link) link.href = external.href;
      const notice = panel?.querySelector('[data-v2-external-notice]');
      const noticeLink = panel?.querySelector('[data-v2-external-notice-link]');
      if (notice) { notice.textContent = external.notice || ''; notice.hidden = !external.notice; }
      if (noticeLink) { noticeLink.hidden = !external.noticeHref; if (external.noticeHref) noticeLink.href = external.noticeHref; else noticeLink.removeAttribute('href'); }
      if (image && defaultImage) transitionHeroImage(image, defaultImage, defaultAlt);
    }
    function clearSelection(){
      setExternalDetail();
      selected=null;setTerminalSelectionState(root,false);
      if(image&&defaultImage) transitionHeroImage(image,defaultImage,defaultAlt);
    }
    function filter(){
      directory?.classList.toggle('is-all-terminals',!coast);
      if (allTerminalGrid) {
        allTerminalGrid.hidden = Boolean(coast);
        const arrangedEntries = coast ? entries : sortTerminalEntries(entries);
        arrangedEntries.forEach(entry => {
          const parent = coast ? originalControlParents.get(entry.control) : allTerminalGrid;
          parent?.append(entry.control);
        });
      }
      updateTerminalCount(root,filterRegionControls(root,search?.value||'',coast));
      visible=entries.filter(e=>!e.control.hidden);
      if(selected&&!visible.includes(selected)) clearSelection();
    }
    function refreshMap(animate=false){
      tabs.forEach(t=>{const active=(t.dataset.coastTab||'')===coast;t.setAttribute('aria-selected',String(active));t.tabIndex=active?0:-1;});
      map.classList.toggle('is-directory-coast',Boolean(coast));
      map.classList.toggle('is-directory-selected',Boolean(selected));
      map.classList.toggle('is-directory-filtered',Boolean(search?.value.trim()));
      applyMapSvgState(root,coast);
      makeMarkers();refreshPressed();renderMap(animate);
    }
    function setCoast(next,resetSearch=false){
      const changed=coast!==next;
      coast=next;
      zoomStep=0;
      if(resetSearch&&search) search.value='';
      clearSelection();filter();
      if(groups) groups.scrollTop=0;
      // Choose the first visible terminal in directory order for a specific coast.
      // Keep the nationwide view unselected and respect the current search filter.
      if (coast && visible.length) {
        select(visible[0], false, { refresh: true, animate: changed });
      } else {
        refreshMap(changed);
      }
    }
    function select(entry,fromMap=false,options={}){
      const changed=coast!==entry.coastId;
      coast=entry.coastId;
      if(changed || markers.find(m=>m.entry===entry)?.button.hidden)zoomStep=0;
      selected=entry;filter();
      // No invented detail data if a directory entry has not yet been linked.
      setExternalDetail(entry);
      if(entry.external){
        // External terminals do not use KSA route, hours or weather previews.
      } else if(entry.terminal){
        const i=entry.view.mapTerminals.indexOf(entry.terminal);
        applyTerminalView(root,entry.terminal,entry.view.regionName,entry.view.terminalWeather[i]||entry.view.weather,entry.regionId);
        if(image) transitionHeroImage(image,entry.view.image,entry.view.imageAlt);
      } else {
        setTerminalSelectionState(root,true);
        setText(root,'[data-v2-terminal-name]',entry.label);
        setText(root,'[data-v2-terminal-address]',infoPendingText());
        setText(root,'[data-v2-contact-value]',PREVIEW_CONTACT);
        renderTerminalRoutes(root,[]);
        root.querySelector('[data-v2-region-link]')?.setAttribute('href','terminal/map.html');
        ['condition','temperature','direction','speed','wave','updated'].forEach(key=>setText(root,`[data-v2-weather-${key}]`,infoPendingText()));
        const advisory=root.querySelector('[data-v2-weather-advisory]');if(advisory)advisory.hidden=true;
      }
      const mapHome = root.querySelector('[data-v2-map-home]');
      if(mapHome) mapHome.setAttribute('href', root.querySelector('[data-v2-region-link]')?.getAttribute('href') || 'terminal/map.html');
      if(changed || options.refresh){refreshMap(changed || Boolean(options.animate));} else {
        map.classList.add('is-directory-selected');refreshPressed();renderMap(false);
      }
      if(groups){
        const gr=groups.getBoundingClientRect(),cr=entry.control.getBoundingClientRect();
        if(cr.top<gr.top)groups.scrollTop-=gr.top-cr.top+4;
        else if(cr.bottom>gr.bottom)groups.scrollTop+=cr.bottom-gr.bottom+4;
      }
      if(fromMap&&changed)markers.find(m=>m.entry===entry)?.button.focus({preventScroll:true});
    }
    entries.forEach(e=>e.control.addEventListener('click',()=>select(e)));
    tabs.forEach((tab,i)=>{
      tab.addEventListener('click',()=>setCoast(tab.dataset.coastTab||''));
      tab.addEventListener('keydown',event=>{
        let index;
        if(event.key==='ArrowRight')index=(i+1)%tabs.length;
        else if(event.key==='ArrowLeft')index=(i+tabs.length-1)%tabs.length;
        else if(event.key==='Home')index=0;else if(event.key==='End')index=tabs.length-1;else return;
        event.preventDefault();tabs[index].focus();setCoast(tabs[index].dataset.coastTab||'');
      });
    });
    root.querySelector('[data-v2-map-reset]')?.addEventListener('click',()=>setCoast('',true));
    root.querySelectorAll('[data-v2-map-zoom]').forEach(button=>button.addEventListener('click',()=>{
      zoomStep=clamp(zoomStep+(button.dataset.v2MapZoom==='in'?1:-1),-1,3);
      renderMap(true);
    }));
    root.querySelector('[data-v2-mobile-map-toggle]')?.addEventListener('click',event=>{
      setMobileMapOpen(root,event.currentTarget.getAttribute('aria-expanded')!=='true');renderMap();
    });
    search?.addEventListener('input',()=>{filter();refreshMap(false);});
    // Empty canvas clicks intentionally leave the selection unchanged.
    if(typeof ResizeObserver==='function') new ResizeObserver(()=>{
      const {w,h}=size();if(w&&h&&`${w}x${h}`!==lastSize)renderMap();
    }).observe(viewport);
    else window.addEventListener('resize',()=>renderMap());
    setTerminalSelectionState(root,false);filter();refreshMap();
  }

  window.PortalV2 = Object.freeze({ buildRegionView, isFieldPending, resolveWeatherIcon, formatRouteDuration, formatRouteFrequency, formatMapTerminalLabel, projectTerminalCoordinate, getIndexMapTerminalPosition, getCoastProvinceCodes, renderMapTerminals, renderTerminalRoutes, getTerminalGuideHref, transitionHeroImage, setTerminalSelectionState, applyTerminalView, applyRegionView, toggleMapZoom, setMapRegionMarkerVisibility, setMapCoastView, handleMapCanvasClick, setMobileMapOpen, filterRegionControls, sortTerminalEntries, updateTerminalCount, getQuickMenuPage, getQuickMenuVisibleCount, getNearestHelpQuestionIndex, getHelpQuestionWheelTargetIndex, getInitialHelpQuestionIndex, getHelpQuestionLoopOffset, applyHelpQuestionLoopOffset, scheduleHelpQuestionLoopReset, getHelpQuestionVisualState, initQuickMenu, initHelpQuestionWheel, initTerminalHomepageNotice, init });

  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', () => {
      init(
        document.querySelector('[data-portal-v2]'),
        window.PORTAL_DATA,
        window.PORTAL_REGION_REGISTRY || [],
        window.PORTAL_WEATHER_FALLBACK_DATA
      );
    });
  }
}());
