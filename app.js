(function () {
  "use strict";

  const config = window.MUYU_CONFIG || {};
  const totalEl = document.getElementById("total-merit");
  const todayEl = document.getElementById("today-merit");
  const onlineEl = document.getElementById("online-count");
  const stage = document.getElementById("stage");
  const fish = stage.querySelector(".fish");
  const mallet = stage.querySelector(".mallet");
  const connectionEl = document.getElementById("connection-status");
  const actionEl = document.getElementById("action-status");

  let supabase;
  let audioContext;
  let todayKey = shanghaiDateKey();
  let currentTotal = 0;
  let currentToday = 0;
  let ready = false;

  function shanghaiDateKey() {
    const parts = new Intl.DateTimeFormat("en", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    return `${values.year}-${values.month}-${values.day}`;
  }

  function displayCount(element, value) {
    element.textContent = Number(value).toLocaleString("zh-CN");
  }

  function renderCounts(total, today, animate) {
    currentTotal = Math.max(currentTotal, Number(total) || 0);
    currentToday = Math.max(currentToday, Number(today) || 0);
    displayCount(totalEl, currentTotal);
    displayCount(todayEl, currentToday);
    if (animate) {
      totalEl.classList.remove("pop");
      void totalEl.offsetWidth;
      totalEl.classList.add("pop");
    }
  }

  function setConnection(message, isError) {
    connectionEl.textContent = message;
    connectionEl.dataset.state = isError ? "error" : "ok";
  }

  function playKnock() {
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      if (!audioContext) audioContext = new AudioContextClass();
      if (audioContext.state === "suspended") void audioContext.resume();

      const now = audioContext.currentTime;
      const oscillator = audioContext.createOscillator();
      oscillator.type = "triangle";
      oscillator.frequency.setValueAtTime(440, now);
      oscillator.frequency.exponentialRampToValueAtTime(140, now + 0.1);
      const gain = audioContext.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.55, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start(now);
      oscillator.stop(now + 0.28);

      const length = Math.floor(audioContext.sampleRate * 0.05);
      const buffer = audioContext.createBuffer(1, length, audioContext.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let index = 0; index < length; index += 1) {
        samples[index] = (Math.random() * 2 - 1) * (1 - index / length);
      }
      const noise = audioContext.createBufferSource();
      noise.buffer = buffer;
      const filter = audioContext.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 1300;
      filter.Q.value = 1.1;
      const noiseGain = audioContext.createGain();
      noiseGain.gain.setValueAtTime(0.3, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(audioContext.destination);
      noise.start(now);
    } catch (error) {
      console.warn("木鱼音效播放失败：", error);
    }
  }

  function animateKnock(event) {
    fish.classList.remove("hit");
    mallet.classList.remove("strike");
    void fish.offsetWidth;
    fish.classList.add("hit");
    mallet.classList.add("strike");

    const box = stage.getBoundingClientRect();
    const x = event && event.clientX ? event.clientX - box.left : box.width / 2;
    const y = event && event.clientY ? event.clientY - box.top : box.height / 2;
    const ripple = document.createElement("span");
    ripple.className = "ripple";
    ripple.setAttribute("aria-hidden", "true");
    stage.appendChild(ripple);

    const merit = document.createElement("span");
    merit.className = "merit";
    merit.textContent = "功德 +1";
    merit.setAttribute("aria-hidden", "true");
    merit.style.left = `${x}px`;
    merit.style.top = `${Math.max(20, y - 30)}px`;
    stage.appendChild(merit);

    window.setTimeout(() => ripple.remove(), 760);
    window.setTimeout(() => merit.remove(), 920);
    window.setTimeout(() => {
      fish.classList.remove("hit");
      mallet.classList.remove("strike");
    }, 320);
  }

  async function loadCounts() {
    const currentDay = shanghaiDateKey();
    if (currentDay !== todayKey) {
      todayKey = currentDay;
      currentToday = 0;
      displayCount(todayEl, 0);
    }

    const [statsResult, dailyResult] = await Promise.all([
      supabase.from("muyu_stats").select("total_merit").eq("id", 1).single(),
      supabase.from("muyu_daily_merit").select("total_merit").eq("day", todayKey).maybeSingle()
    ]);

    if (statsResult.error) throw statsResult.error;
    if (dailyResult.error) throw dailyResult.error;
    renderCounts(statsResult.data.total_merit, dailyResult.data?.total_merit ?? 0, false);
    ready = true;
    stage.disabled = false;
    setConnection("实时同步中", false);
  }

  async function knock(event) {
    if (!ready) return;
    playKnock();
    actionEl.textContent = "";

    const { data, error } = await supabase.rpc("record_muyu_knock");
    if (error) {
      console.error("功德同步失败：", error);
      actionEl.textContent = "同步失败，请检查网络后重试。";
      setConnection("实时服务连接异常", true);
      return;
    }

    const result = Array.isArray(data) ? data[0] : data;
    if (!result || result.total_merit == null || result.today_merit == null) {
      console.error("功德同步失败：服务返回了无效结果。", data);
      actionEl.textContent = "同步失败，服务返回无效数据。";
      return;
    }

    if (shanghaiDateKey() !== todayKey) {
      todayKey = shanghaiDateKey();
      currentToday = 0;
    }
    renderCounts(result.total_merit, result.today_merit, true);
    animateKnock(event);
  }

  function loadSupabaseClient() {
    if (window.supabase) return Promise.resolve(window.supabase);

    const sources = [
      "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2",
      "https://unpkg.com/@supabase/supabase-js@2"
    ];

    function loadSource(source) {
      return new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = source;
        script.onload = () => window.supabase
          ? resolve(window.supabase)
          : reject(new Error(`Supabase client did not initialize from ${source}`));
        script.onerror = () => reject(new Error(`Failed to load ${source}`));
        document.head.appendChild(script);
      });
    }

    return sources.reduce(
      (previous, source) => previous.catch(() => loadSource(source)),
      Promise.reject(new Error("start"))
    );
  }

  async function init() {
    if (
      typeof config.supabaseUrl !== "string" ||
      typeof config.supabaseAnonKey !== "string" ||
      !config.supabaseUrl.includes(".supabase.co") ||
      config.supabaseAnonKey === "YOUR_SUPABASE_ANON_KEY"
    ) {
      setConnection("请先配置 Supabase 项目以启用全站实时同步", true);
      return;
    }

    let supabaseSdk;
    try {
      supabaseSdk = await loadSupabaseClient();
    } catch (error) {
      console.error("无法加载 Supabase 客户端：", error);
      setConnection("实时服务脚本加载失败，请检查网络或浏览器拦截设置", true);
      return;
    }

    supabase = supabaseSdk.createClient(config.supabaseUrl, config.supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    });

    supabase
      .channel("muyu-merit-updates")
      .on("postgres_changes", { event: "*", schema: "public", table: "muyu_stats" }, () => {
        void loadCounts().catch((error) => {
          console.error("读取累计功德失败：", error);
          setConnection("功德数据读取失败，请检查 Supabase 配置", true);
        });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "muyu_daily_merit" }, (payload) => {
        const changedDay = payload.new?.day || payload.old?.day;
        if (changedDay === todayKey) {
          void loadCounts().catch((error) => {
            console.error("读取今日功德失败：", error);
            setConnection("功德数据读取失败，请检查 Supabase 配置", true);
          });
        }
      })
      .subscribe((status) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          setConnection("实时功德同步连接异常", true);
        }
      });

    const presenceKey = window.crypto?.randomUUID
      ? window.crypto.randomUUID()
      : `visitor-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const presenceChannel = supabase.channel("muyu-online-visitors", {
      config: { presence: { key: presenceKey } }
    });
    presenceChannel
      .on("presence", { event: "sync" }, () => {
        onlineEl.textContent = Object.keys(presenceChannel.presenceState()).length.toLocaleString("zh-CN");
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          const { error } = await presenceChannel.track({ online_at: new Date().toISOString() });
          if (error) {
            console.error("在线状态登记失败：", error);
            setConnection("在线人数统计暂不可用", true);
          }
          return;
        }
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          console.error("在线人数服务连接异常：", status);
          onlineEl.textContent = "—";
        }
      });

    void loadCounts().catch((error) => {
      console.error("读取功德数据失败：", error);
      setConnection("无法连接功德数据，请检查 Supabase 配置", true);
    });
    window.setInterval(() => {
      if (shanghaiDateKey() !== todayKey) {
        void loadCounts().catch((error) => {
          console.error("切换今日功德数据失败：", error);
          setConnection("今日功德数据读取失败", true);
        });
      }
    }, 60_000);
  }

  stage.addEventListener("click", (event) => {
    void knock(event);
  });
  document.addEventListener("keydown", (event) => {
    if (event.code === "Space" && !event.repeat) {
      event.preventDefault();
      void knock(null);
    }
  });

  init();
})();
