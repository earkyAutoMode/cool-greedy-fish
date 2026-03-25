/**
 * 炫酷贪吃鱼 (Cool Greedy Fish)
 * 核心逻辑实现
 */

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// UI 元素
const scoreEl = document.getElementById('score');
const speedEl = document.getElementById('speed');
const energyBarEl = document.getElementById('energy-bar');
const startScreen = document.getElementById('start-screen');
const gameOverScreen = document.getElementById('game-over-screen');
const finalScoreEl = document.getElementById('final-score');
const startBtn = document.getElementById('start-btn');
const restartBtn = document.getElementById('restart-btn');

// 游戏状态
let gameState = 'START'; // START, PLAYING, GAMEOVER
let score = 0;
let fish = null;
let foods = [];
let obstacles = [];
let particles = [];
let mouse = { x: 0, y: 0 };
let isSprinting = false;
let gameSpeedMult = 1.0;
let frameCount = 0;

// 配置
const CONFIG = {
    initialSpeed: 4,
    maxSpeedMult: 3.5,
    speedIncrement: 0.05,
    initialBodySize: 10,
    bodyGrowAmount: 1,
    maxFoods: 15,
    maxObstacles: 5,
    obstacleSpawnInterval: 180, // 帧
    maxEnergy: 100,
    sprintEnergyCost: 0.8,
    energyRecoverRate: 0.15,
    sprintSpeedMult: 2.2,
    fishColors: ['#00f2fe', '#4facfe', '#736EFE', '#5D5FEF']
};

// 辅助函数：随机数
const random = (min, max) => Math.random() * (max - min) + min;

// 粒子系统
class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.color = color;
        this.size = random(2, 5);
        this.speedX = random(-3, 3);
        this.speedY = random(-3, 3);
        this.life = 1.0;
        this.decay = random(0.015, 0.03);
    }
    update() {
        this.x += this.speedX;
        this.y += this.speedY;
        this.life -= this.decay;
    }
    draw() {
        ctx.globalAlpha = this.life;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.fill();
        ctx.globalAlpha = 1.0;
    }
}

// 鱼类对象
class Fish {
    constructor() {
        this.reset();
    }
    reset() {
        this.x = canvas.width / 2;
        this.y = canvas.height / 2;
        this.segments = [];
        this.length = 15; // 初始长度
        this.baseSize = CONFIG.initialBodySize;
        this.angle = 0;
        this.energy = CONFIG.maxEnergy;
        
        // 初始化身体段
        for(let i = 0; i < this.length; i++) {
            this.segments.push({ x: this.x, y: this.y });
        }
    }
    update() {
        // 计算目标角度
        const dx = mouse.x - this.x;
        const dy = mouse.y - this.y;
        const targetAngle = Math.atan2(dy, dx);
        
        // 平滑旋转
        let diff = targetAngle - this.angle;
        while (diff < -Math.PI) diff += Math.PI * 2;
        while (diff > Math.PI) diff -= Math.PI * 2;
        this.angle += diff * 0.1;
        
        // 移动
        const currentSpeed = CONFIG.initialSpeed * gameSpeedMult * (isSprinting && this.energy > 5 ? CONFIG.sprintSpeedMult : 1);
        this.x += Math.cos(this.angle) * currentSpeed;
        this.y += Math.sin(this.angle) * currentSpeed;
        
        // 边界处理
        if(this.x < 0) this.x = canvas.width;
        if(this.x > canvas.width) this.x = 0;
        if(this.y < 0) this.y = canvas.height;
        if(this.y > canvas.height) this.y = 0;
        
        // 更新身体段
        this.segments.unshift({ x: this.x, y: this.y });
        if(this.segments.length > this.length) {
            this.segments.pop();
        }
        
        // 冲刺与体力
        if(isSprinting && this.energy > 0) {
            this.energy -= CONFIG.sprintEnergyCost;
            if(this.energy <= 0) {
                this.energy = 0;
                isSprinting = false;
            }
        } else if (this.energy < CONFIG.maxEnergy) {
            this.energy += CONFIG.energyRecoverRate;
        }
        energyBarEl.style.width = `${(this.energy / CONFIG.maxEnergy) * 100}%`;
    }
    draw() {
        // 绘制鱼身（从尾到头）
        for(let i = this.segments.length - 1; i >= 0; i--) {
            const seg = this.segments[i];
            const sizeMult = 1 - (i / this.segments.length) * 0.5;
            const size = (this.baseSize + Math.sin(frameCount * 0.1 + i * 0.5) * 2) * sizeMult;
            
            ctx.beginPath();
            ctx.arc(seg.x, seg.y, size, 0, Math.PI * 2);
            // 渐变色
            const colorIndex = Math.floor((i / this.segments.length) * CONFIG.fishColors.length);
            ctx.fillStyle = CONFIG.fishColors[colorIndex] || CONFIG.fishColors[0];
            ctx.shadowBlur = i === 0 ? 15 : 0;
            ctx.shadowColor = CONFIG.fishColors[0];
            ctx.fill();
            ctx.shadowBlur = 0;
        }
        
        // 绘制眼睛（头部）
        const head = this.segments[0];
        ctx.fillStyle = '#fff';
        const eyeOffset = this.baseSize * 0.6;
        const eyeX1 = head.x + Math.cos(this.angle + 0.5) * eyeOffset;
        const eyeY1 = head.y + Math.sin(this.angle + 0.5) * eyeOffset;
        const eyeX2 = head.x + Math.cos(this.angle - 0.5) * eyeOffset;
        const eyeY2 = head.y + Math.sin(this.angle - 0.5) * eyeOffset;
        
        ctx.beginPath(); ctx.arc(eyeX1, eyeY1, 3, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(eyeX2, eyeY2, 3, 0, Math.PI * 2); ctx.fill();
    }
}

// 食物
class Food {
    constructor() {
        this.spawn();
    }
    spawn() {
        this.x = Math.random() * canvas.width;
        this.y = Math.random() * canvas.height;
        this.size = random(4, 7);
        this.color = `hsl(${random(0, 360)}, 100%, 70%)`;
        this.pulse = 0;
    }
    draw() {
        this.pulse += 0.1;
        const glowSize = this.size + Math.sin(this.pulse) * 3;
        ctx.beginPath();
        ctx.arc(this.x, this.y, glowSize, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.shadowBlur = 10;
        ctx.shadowColor = this.color;
        ctx.fill();
        ctx.shadowBlur = 0;
    }
}

// 障碍物 (海胆)
class Obstacle {
    constructor() {
        this.spawn();
    }
    spawn() {
        // 确保不在鱼附近生成
        do {
            this.x = Math.random() * canvas.width;
            this.y = Math.random() * canvas.height;
        } while (Math.hypot(this.x - fish.x, this.y - fish.y) < 200);
        
        this.size = random(15, 25);
        this.angle = 0;
        this.rotationSpeed = random(-0.05, 0.05);
        this.spikes = Math.floor(random(8, 14));
    }
    draw() {
        this.angle += this.rotationSpeed;
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);
        ctx.beginPath();
        ctx.fillStyle = '#ff4d4d';
        ctx.shadowBlur = 15;
        ctx.shadowColor = '#ff4d4d';
        
        for(let i = 0; i < this.spikes * 2; i++) {
            const r = i % 2 === 0 ? this.size : this.size * 0.5;
            const a = (i / this.spikes) * Math.PI;
            ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        ctx.shadowBlur = 0;
    }
}

// 初始化/重置
function init() {
    score = 0;
    gameSpeedMult = 1.0;
    foods = [];
    obstacles = [];
    particles = [];
    fish = new Fish();
    
    for(let i = 0; i < CONFIG.maxFoods; i++) foods.push(new Food());
    for(let i = 0; i < 2; i++) obstacles.push(new Obstacle());
    
    scoreEl.innerText = score;
    speedEl.innerText = '1.0';
    energyBarEl.style.width = '100%';
}

// 碰撞检测
function checkCollisions() {
    const head = fish.segments[0];
    
    // 食物碰撞
    for(let i = foods.length - 1; i >= 0; i--) {
        const f = foods[i];
        const dist = Math.hypot(head.x - f.x, head.y - f.y);
        if(dist < fish.baseSize + f.size) {
            // 进食
            score += 10;
            fish.length += CONFIG.bodyGrowAmount;
            
            // 增加速度难度
            gameSpeedMult = Math.min(CONFIG.maxSpeedMult, 1.0 + (score / 100) * CONFIG.speedIncrement);
            
            // 粒子特效
            for(let j = 0; j < 10; j++) particles.push(new Particle(f.x, f.y, f.color));
            
            // 刷新食物
            f.spawn();
            
            // 更新 UI
            scoreEl.innerText = score;
            speedEl.innerText = gameSpeedMult.toFixed(1);
        }
    }
    
    // 障碍物碰撞
    for(let obs of obstacles) {
        const dist = Math.hypot(head.x - obs.x, head.y - obs.y);
        if(dist < fish.baseSize + obs.size * 0.7) {
            endGame();
        }
    }
}

function endGame() {
    gameState = 'GAMEOVER';
    gameOverScreen.classList.remove('hidden');
    finalScoreEl.innerText = score;
}

// 循环
function animate() {
    frameCount++;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    if(gameState === 'PLAYING') {
        fish.update();
        checkCollisions();
        
        // 动态增加障碍物
        if(frameCount % CONFIG.obstacleSpawnInterval === 0 && obstacles.length < CONFIG.maxObstacles + Math.floor(score/500)) {
            obstacles.push(new Obstacle());
        }
    }
    
    // 绘制所有元素
    foods.forEach(f => f.draw());
    obstacles.forEach(o => o.draw());
    if(fish) fish.draw();
    
    // 粒子更新与绘制
    for(let i = particles.length - 1; i >= 0; i--) {
        particles[i].update();
        particles[i].draw();
        if(particles[i].life <= 0) particles.splice(i, 1);
    }
    
    requestAnimationFrame(animate);
}

// 屏幕适配
function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    if(fish && gameState === 'START') {
        fish.x = canvas.width / 2;
        fish.y = canvas.height / 2;
    }
}

// 事件监听
window.addEventListener('resize', resize);
window.addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
});
window.addEventListener('mousedown', () => { if(gameState === 'PLAYING') isSprinting = true; });
window.addEventListener('mouseup', () => isSprinting = false);
window.addEventListener('keydown', e => {
    if(e.code === 'Space' && gameState === 'PLAYING') isSprinting = true;
});
window.addEventListener('keyup', e => {
    if(e.code === 'Space') isSprinting = false;
});

// 触摸支持
window.addEventListener('touchstart', e => {
    if(gameState === 'PLAYING') isSprinting = true;
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
}, {passive: false});
window.addEventListener('touchmove', e => {
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
    e.preventDefault();
}, {passive: false});
window.addEventListener('touchend', () => isSprinting = false);

startBtn.addEventListener('click', () => {
    init();
    gameState = 'PLAYING';
    startScreen.classList.add('hidden');
});

restartBtn.addEventListener('click', () => {
    init();
    gameState = 'PLAYING';
    gameOverScreen.classList.add('hidden');
});

// 启动
resize();
gameState = 'START';
fish = new Fish(); // 初始背景展示用
animate();
