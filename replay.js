// roslib.js の代わり。ROS につながず、runs.json（ロボコンの2026年のコードを手元で実際に走らせた記録）を再生する。
// 画面（index.html）からは、いつもの ROSLIB に見える。/sim/goto で行き先を受け取ると、いまの場所からその行き先への記録を流す。
(function () {
  const subs = {}, emit = (name, msg) => (subs[name] || []).forEach(cb => cb(msg));
  let data = null, here = 'start', pose = null, playing = null;
  const ready = fetch('runs.json').then(r => r.json()).then(d => {
    data = d; const f = d.runs.find(r => r.from === 'start').frames[0]; pose = f; idle();
  });
  const view = f => emit('/sim/view', { data: [f[1], f[2], f[3], f[4], f[5], f[6], f[7], 0, 0, ''].join(',') });
  function idle() { if (!playing && pose) view([0, pose[1], pose[2], pose[3], 0, 0, 0, 0]); }
  setInterval(idle, 200);
  function play(to) {
    if (!data || playing || to === here) return;
    const run = data.runs.find(r => r.from === here && r.to === to);
    if (!run) return;
    const t0 = performance.now(), logs = run.logs.slice(), frames = run.frames;
    if (run.route) emit('/msg/route', { route: run.route.map(([x, y]) => ({ x, y, theta: 0 })) });
    let i = 0;
    playing = setInterval(() => {
      const t = (performance.now() - t0) / 1000;
      while (logs.length && logs[0][0] <= t) { const [, name, msg] = logs.shift(); emit('/rosout', { name, msg, level: 20 }); }
      while (i < frames.length - 1 && frames[i + 1][0] <= t) i++;
      pose = frames[i]; view(pose);
      if (i >= frames.length - 1 && !logs.length) { clearInterval(playing); playing = null; here = to; }
    }, 33);
  }
  function reset() { if (playing) { clearInterval(playing); playing = null; } here = 'start'; if (data) pose = data.runs.find(r => r.from === 'start').frames[0]; emit('/msg/route', { route: [] }); }
  window.ROSLIB = {
    Ros: function () { this.on = (ev, cb) => { if (ev === 'connection') ready.then(() => setTimeout(cb, 0)); }; },
    Topic: function (o) {
      this.subscribe = cb => { (subs[o.name] = subs[o.name] || []).push(cb); };
      this.publish = m => { if (o.name === '/sim/goto') play(m.data); else if (o.name === '/sim/reset') reset(); };
    },
    Service: function () { this.callService = () => {}; },   // 調整のつまみは記録では効かないので、何もしない
    Message: function (m) { return m; },
    ServiceRequest: function (m) { return m; },
  };
})();
