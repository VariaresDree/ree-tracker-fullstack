// src/utils/gate.js
//
// At most `max` of something at a time; the rest wait their turn, in order.
'use strict';

function gate(max) {
    let running = 0;
    const queue = [];
    const next = () => {
        if (running >= max || queue.length === 0) return;
        running += 1;
        const { run, resolve, reject } = queue.shift();
        Promise.resolve().then(run).then(resolve, reject).finally(() => { running -= 1; next(); });
    };
    return (run) => new Promise((resolve, reject) => { queue.push({ run, resolve, reject }); next(); });
}

module.exports = { gate };
