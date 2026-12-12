import { WORLD_WIDTH, WORLD_HEIGHT, PLAYER_CONFIG, WEAPONS } from './config.js?v=1.0.6';

export class ArenaRenderer {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.canvas.width = WORLD_WIDTH;
        this.canvas.height = WORLD_HEIGHT;
    }

    render(engine) {
        const ctx = this.ctx;
        ctx.save();

        // Screen shake
        if (engine.shakeTime > 0 && engine.shakeMagnitude > 0) {
            const dx = (Math.random() - 0.5) * 2 * engine.shakeMagnitude;
            const dy = (Math.random() - 0.5) * 2 * engine.shakeMagnitude;
            ctx.translate(dx, dy);
        }

        this._drawGround(ctx, engine.mapId);
        this._drawFootprints(ctx, engine.footprints);
        this._drawPickups(ctx, engine.pickups, engine.elapsed);
        this._drawObstacles(ctx, engine.obstacles);
        this._drawPlayers(ctx, [...engine.players.values()], engine.elapsed);
        this._drawProjectiles(ctx, engine.projectiles);
        this._drawParticles(ctx, engine.particles);
        this._drawFloatingTexts(ctx, engine.floatingTexts);
        this._drawAmbientParticles(ctx, engine.snowflakes, engine.mapId);

        ctx.restore();

        // Crisp HUD (no shake) — keep corners clear during active play; scoreboard is shown when paused
        if (engine.phase === 'playing') {
            this._drawKillFeed(ctx, engine.killFeed);
        }

        if (engine.phase === 'countdown') {
            this._drawCountdown(ctx, engine.countdown);
        }
    }

    _drawGround(ctx, mapId = 'snow') {
        const grad = ctx.createRadialGradient(
            WORLD_WIDTH * 0.5, WORLD_HEIGHT * 0.5, 120,
            WORLD_WIDTH * 0.5, WORLD_HEIGHT * 0.5, WORLD_WIDTH * 0.65
        );

        if (mapId === 'desert') {
            grad.addColorStop(0, '#fef3c7');
            grad.addColorStop(0.65, '#fde68a');
            grad.addColorStop(1, '#f59e0b');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

            ctx.strokeStyle = 'rgba(180, 83, 9, 0.22)';
            ctx.lineWidth = 10;
            ctx.strokeRect(10, 10, WORLD_WIDTH - 20, WORLD_HEIGHT - 20);

            // Subtle desert sun/dune rings in center
            ctx.save();
            ctx.translate(WORLD_WIDTH / 2, WORLD_HEIGHT / 2);
            ctx.strokeStyle = 'rgba(217, 119, 6, 0.16)';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(0, 0, 110, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(0, 0, 180, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        } else if (mapId === 'mars') {
            grad.addColorStop(0, '#c2410c');
            grad.addColorStop(0.6, '#9a3412');
            grad.addColorStop(1, '#431407');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

            ctx.strokeStyle = 'rgba(251, 146, 60, 0.28)';
            ctx.lineWidth = 10;
            ctx.strokeRect(10, 10, WORLD_WIDTH - 20, WORLD_HEIGHT - 20);

            // Subtle Martian landing pad reticle in center
            ctx.save();
            ctx.translate(WORLD_WIDTH / 2, WORLD_HEIGHT / 2);
            ctx.strokeStyle = 'rgba(253, 186, 116, 0.18)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(0, 0, 120, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(-150, 0);
            ctx.lineTo(150, 0);
            ctx.moveTo(0, -150);
            ctx.lineTo(0, 150);
            ctx.stroke();
            ctx.restore();
        } else {
            grad.addColorStop(0, '#f0f9ff');
            grad.addColorStop(0.65, '#e0f2fe');
            grad.addColorStop(1, '#bae6fd');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

            ctx.strokeStyle = 'rgba(14, 116, 144, 0.16)';
            ctx.lineWidth = 10;
            ctx.strokeRect(10, 10, WORLD_WIDTH - 20, WORLD_HEIGHT - 20);

            // Subtle center snowflake emblem
            ctx.save();
            ctx.translate(WORLD_WIDTH / 2, WORLD_HEIGHT / 2);
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
            ctx.lineWidth = 4;
            for (let i = 0; i < 6; i++) {
                ctx.rotate(Math.PI / 3);
                ctx.beginPath();
                ctx.moveTo(0, -110);
                ctx.lineTo(0, 110);
                ctx.stroke();
            }
            ctx.restore();
        }
    }

    _drawFootprints(ctx, footprints) {
        for (const fp of footprints) {
            const alpha = (fp.life / fp.maxLife) * 0.25;
            ctx.fillStyle = `rgba(100, 116, 139, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(fp.x, fp.y, 4, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    _drawObstacles(ctx, obstacles) {
        for (const ob of obstacles) {
            ctx.save();
            ctx.translate(ob.x, ob.y);

            // Ground shadow
            ctx.fillStyle = 'rgba(15, 23, 42, 0.12)';
            ctx.beginPath();
            ctx.ellipse(6, 10, ob.radius * 1.05, ob.radius * 0.85, 0, 0, Math.PI * 2);
            ctx.fill();

            if (ob.type === 'pine') {
                // Snowy pine tree (top-down layered)
                const layers = [
                    { r: ob.radius, col: '#14532d' },
                    { r: ob.radius * 0.78, col: '#166534' },
                    { r: ob.radius * 0.52, col: '#15803d' },
                    { r: ob.radius * 0.28, col: '#f8fafc' }
                ];
                for (const l of layers) {
                    ctx.fillStyle = l.col;
                    ctx.beginPath();
                    ctx.arc(0, 0, l.r, 0, Math.PI * 2);
                    ctx.fill();
                }
                // Snow speckles on outer branches
                ctx.fillStyle = 'rgba(255,255,255,0.75)';
                for (let i = 0; i < 6; i++) {
                    const a = i * (Math.PI / 3) + ob.seed * 6;
                    ctx.beginPath();
                    ctx.arc(Math.cos(a) * ob.radius * 0.72, Math.sin(a) * ob.radius * 0.72, 5, 0, Math.PI * 2);
                    ctx.fill();
                }
            } else if (ob.type === 'boulder') {
                // Ice boulder
                ctx.fillStyle = '#64748b';
                ctx.beginPath();
                ctx.arc(0, 0, ob.radius, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#94a3b8';
                ctx.beginPath();
                ctx.arc(-ob.radius * 0.18, -ob.radius * 0.18, ob.radius * 0.72, 0, Math.PI * 2);
                ctx.fill();
                // Snow cap
                ctx.fillStyle = '#f8fafc';
                ctx.beginPath();
                ctx.arc(-ob.radius * 0.15, -ob.radius * 0.22, ob.radius * 0.45, 0, Math.PI * 2);
                ctx.fill();
            } else if (ob.type === 'snowman') {
                // Cute top-down snowman
                ctx.fillStyle = '#ffffff';
                ctx.strokeStyle = '#cbd5e1';
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.arc(0, 0, ob.radius, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();

                // Scarf
                ctx.strokeStyle = '#ef4444';
                ctx.lineWidth = 5;
                ctx.beginPath();
                ctx.arc(0, 0, ob.radius * 0.62, 0, Math.PI * 2);
                ctx.stroke();

                // Head
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.arc(0, 0, ob.radius * 0.52, 0, Math.PI * 2);
                ctx.fill();

                // Carrot nose
                ctx.fillStyle = '#f97316';
                ctx.beginPath();
                ctx.moveTo(ob.radius * 0.35, -3);
                ctx.lineTo(ob.radius * 0.85, 0);
                ctx.lineTo(ob.radius * 0.35, 3);
                ctx.closePath();
                ctx.fill();
            } else if (ob.type === 'palm') {
                // Desert Palm Tree (starburst fronds + trunk)
                ctx.fillStyle = '#15803d';
                for (let i = 0; i < 6; i++) {
                    const a = i * (Math.PI / 3) + ob.seed * 6;
                    ctx.save();
                    ctx.rotate(a);
                    ctx.beginPath();
                    ctx.ellipse(ob.radius * 0.48, 0, ob.radius * 0.55, ob.radius * 0.22, 0, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.restore();
                }
                ctx.fillStyle = '#92400e';
                ctx.beginPath();
                ctx.arc(0, 0, ob.radius * 0.28, 0, Math.PI * 2);
                ctx.fill();
            } else if (ob.type === 'sandrock') {
                // Sandstone boulder
                ctx.fillStyle = '#b45309';
                ctx.beginPath();
                ctx.arc(0, 0, ob.radius, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#d97706';
                ctx.beginPath();
                ctx.arc(-ob.radius * 0.15, -ob.radius * 0.15, ob.radius * 0.72, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#fcd34d';
                ctx.beginPath();
                ctx.arc(-ob.radius * 0.2, -ob.radius * 0.2, ob.radius * 0.35, 0, Math.PI * 2);
                ctx.fill();
            } else if (ob.type === 'cactus') {
                // Top-down cactus
                ctx.fillStyle = '#166534';
                ctx.strokeStyle = '#14532d';
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.arc(0, 0, ob.radius * 0.82, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                ctx.fillStyle = '#22c55e';
                ctx.beginPath();
                ctx.arc(0, 0, ob.radius * 0.45, 0, Math.PI * 2);
                ctx.fill();
            } else if (ob.type === 'oasis') {
                // Desert Oasis water pool
                ctx.fillStyle = '#d97706';
                ctx.beginPath();
                ctx.arc(0, 0, ob.radius, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#06b6d4';
                ctx.beginPath();
                ctx.arc(0, 0, ob.radius * 0.84, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#67e8f9';
                ctx.beginPath();
                ctx.arc(-ob.radius * 0.18, -ob.radius * 0.18, ob.radius * 0.42, 0, Math.PI * 2);
                ctx.fill();
            } else if (ob.type === 'marsrock') {
                // Rusty Martian boulder
                ctx.fillStyle = '#7c2d12';
                ctx.beginPath();
                ctx.arc(0, 0, ob.radius, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#9a3412';
                ctx.beginPath();
                ctx.arc(-ob.radius * 0.15, -ob.radius * 0.15, ob.radius * 0.72, 0, Math.PI * 2);
                ctx.fill();
            } else if (ob.type === 'dome') {
                // Space habitat dome
                ctx.fillStyle = '#cbd5e1';
                ctx.strokeStyle = '#38bdf8';
                ctx.lineWidth = 4;
                ctx.beginPath();
                ctx.arc(0, 0, ob.radius, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
                ctx.beginPath();
                ctx.arc(-ob.radius * 0.14, -ob.radius * 0.14, ob.radius * 0.6, 0, Math.PI * 2);
                ctx.fill();
            } else if (ob.type === 'crater') {
                // Deep Mars crater
                ctx.fillStyle = '#7c2d12';
                ctx.strokeStyle = '#ea580c';
                ctx.lineWidth = 4;
                ctx.beginPath();
                ctx.arc(0, 0, ob.radius, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                ctx.fillStyle = '#431407';
                ctx.beginPath();
                ctx.arc(4, 4, ob.radius * 0.65, 0, Math.PI * 2);
                ctx.fill();
            } else if (ob.type === 'crystal') {
                // Glowing alien space crystal
                ctx.fillStyle = '#7e22ce';
                ctx.strokeStyle = '#e879f9';
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.arc(0, 0, ob.radius * 0.85, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                ctx.fillStyle = '#f0abfc';
                ctx.beginPath();
                ctx.arc(0, 0, ob.radius * 0.4, 0, Math.PI * 2);
                ctx.fill();
            } else {
                // Igloo / snow fort
                ctx.fillStyle = '#e0f2fe';
                ctx.strokeStyle = '#38bdf8';
                ctx.lineWidth = 4;
                ctx.beginPath();
                ctx.arc(0, 0, ob.radius, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();

                ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(0, 0, ob.radius * 0.65, 0, Math.PI * 2);
                ctx.stroke();
                ctx.beginPath();
                ctx.arc(0, 0, ob.radius * 0.32, 0, Math.PI * 2);
                ctx.stroke();
            }

            ctx.restore();
        }
    }

    _drawPickups(ctx, pickups, elapsed) {
        for (const pk of pickups) {
            const bob = Math.sin(elapsed * 4 + pk.bobPhase) * 4;
            ctx.save();
            ctx.translate(pk.x, pk.y + bob);

            const glowColor =
                pk.type === 'bazooka' ? 'rgba(239, 68, 68, 0.34)' :
                pk.type === 'machinegun' ? 'rgba(250, 204, 21, 0.34)' :
                pk.type === 'flamethrower' ? 'rgba(249, 115, 22, 0.36)' :
                'rgba(34, 211, 238, 0.35)';

            ctx.fillStyle = glowColor;
            ctx.beginPath();
            ctx.arc(0, 0, 28 + Math.sin(elapsed * 5 + pk.bobPhase) * 3, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#0f172a';
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(0, 0, 22, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            ctx.font = 'bold 24px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle =
                pk.type === 'bazooka' ? '#f87171' :
                pk.type === 'machinegun' ? '#facc15' :
                pk.type === 'flamethrower' ? '#fb923c' :
                '#22d3ee';
            const icon = pk.type === 'shield' ? '⛨' : WEAPONS[pk.type].icon;
            ctx.fillText(icon, 0, 1);

            ctx.restore();
        }
    }

    _drawPlayers(ctx, players, elapsed) {
        for (const p of players) {
            if (!p.alive) continue;

            ctx.save();
            ctx.translate(p.x, p.y);

            // Disconnected (abandoned) players are ghosted & untargetable
            if (!p.connected) {
                ctx.globalAlpha = 0.35;
            } else if (p.invulnTimer > 0 && Math.floor(elapsed * 12) % 2 === 0) {
                ctx.globalAlpha = 0.55;
            }

            // Shadow
            ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
            ctx.beginPath();
            ctx.ellipse(3, 8, PLAYER_CONFIG.radius, PLAYER_CONFIG.radius * 0.78, 0, 0, Math.PI * 2);
            ctx.fill();

            // Ice Shield ring
            if (p.shield > 0) {
                ctx.strokeStyle = '#38bdf8';
                ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
                ctx.lineWidth = 4;
                ctx.beginPath();
                ctx.arc(0, 0, PLAYER_CONFIG.radius + 9, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
            }

            // Aiming line indicator (clean mid-length sight)
            ctx.save();
            ctx.rotate(p.aimAngle);
            const aimStart = PLAYER_CONFIG.radius + 6;
            const aimEnd = PLAYER_CONFIG.radius + 70;

            // Dark outer stroke for contrast on white snow
            ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
            ctx.lineWidth = 5;
            ctx.lineCap = 'round';
            ctx.setLineDash([8, 6]);
            ctx.beginPath();
            ctx.moveTo(aimStart, 0);
            ctx.lineTo(aimEnd, 0);
            ctx.stroke();

            // Bright player-colored inner sight line
            ctx.strokeStyle = p.color.hex;
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(aimStart, 0);
            ctx.lineTo(aimEnd, 0);
            ctx.stroke();
            ctx.setLineDash([]);

            // Reticle dot at tip
            ctx.fillStyle = p.color.hex;
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(aimEnd + 3, 0, 4, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // Top-down character animation (feet, arms, torso, head)
            const swing = Math.sin(p.walkPhase || 0);
            const footStride = swing * 7;
            const armSwing = swing * 6;
            const bodyColor = p.hitFlash > 0 ? '#ffffff' : p.color.hex;
            const armColor = p.hitFlash > 0 ? '#ffffff' : p.color.dark;

            // Feet (winter boots poking out in front, alternating stride)
            ctx.fillStyle = '#1e293b';
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.ellipse(10 + footStride, -9, 8, 5, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            ctx.beginPath();
            ctx.ellipse(10 - footStride, 9, 8, 5, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // Side Arms (moving ellipses on left & right)
            ctx.fillStyle = armColor;
            ctx.beginPath();
            ctx.ellipse(-armSwing, -PLAYER_CONFIG.radius + 1, 9, 6, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            ctx.beginPath();
            ctx.ellipse(armSwing, PLAYER_CONFIG.radius - 1, 9, 6, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // Weapon visual in hand
            if (p.weapon === 'bazooka') {
                ctx.fillStyle = '#334155';
                ctx.fillRect(6, -6, 28, 12);
                ctx.fillStyle = '#ef4444';
                ctx.fillRect(28, -7, 8, 14);
            } else if (p.weapon === 'machinegun') {
                ctx.fillStyle = '#1e293b';
                ctx.fillRect(8, -5, 26, 10);
                ctx.fillStyle = '#facc15';
                ctx.fillRect(14, -7, 8, 4);
                ctx.fillStyle = '#64748b';
                ctx.fillRect(32, -3, 7, 6);
            } else if (p.weapon === 'flamethrower') {
                ctx.fillStyle = '#7c2d12';
                ctx.fillRect(8, -6, 22, 12);
                ctx.fillStyle = '#f97316';
                ctx.fillRect(28, -5, 10, 10);
            } else {
                // Basic Pistol
                ctx.fillStyle = '#334155';
                ctx.fillRect(12, 2, 18, 7);
                ctx.fillStyle = '#94a3b8';
                ctx.fillRect(26, 3, 5, 5);
            }

            // Parka torso
            ctx.fillStyle = bodyColor;
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(0, 0, PLAYER_CONFIG.radius - 2, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // Head / Beanie + pom-pom
            ctx.fillStyle = p.hitFlash > 0 ? '#ffffff' : p.color.light;
            ctx.beginPath();
            ctx.arc(2, 0, 12, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(-1, 0, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            // Name tag & HP bar above head (keep faded if disconnected)
            ctx.globalAlpha = p.connected ? 1 : 0.45;
            const barW = 48;
            const barH = 6;
            const barY = -PLAYER_CONFIG.radius - 16;

            ctx.fillStyle = 'rgba(15, 23, 42, 0.7)';
            ctx.fillRect(-barW / 2, barY, barW, barH);
            ctx.fillStyle = p.hp > 40 ? '#22c55e' : '#ef4444';
            ctx.fillRect(-barW / 2, barY, barW * (p.hp / PLAYER_CONFIG.maxHp), barH);

            ctx.font = 'bold 14px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = p.connected ? '#0f172a' : '#64748b';
            ctx.fillText(p.connected ? p.name : `${p.name} (AFK)`, 0, barY - 6);

            ctx.restore();
        }
    }

    _drawProjectiles(ctx, projectiles) {
        for (const pr of projectiles) {
            ctx.save();
            ctx.translate(pr.x, pr.y);
            ctx.rotate(pr.angle);

            if (pr.weaponId === 'bazooka') {
                ctx.fillStyle = '#ef4444';
                ctx.beginPath();
                ctx.ellipse(0, 0, 16, 9, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#fef08a';
                ctx.beginPath();
                ctx.arc(-10, 0, 6, 0, Math.PI * 2);
                ctx.fill();
            } else if (pr.weaponId === 'flamethrower') {
                const progress = pr.traveled / pr.maxRange;
                const r = pr.radius * (0.75 + progress * 0.9);
                ctx.globalAlpha = Math.max(0.2, 1 - progress * 0.75);
                ctx.fillStyle = '#f97316';
                ctx.beginPath();
                ctx.arc(0, 0, r, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#fef08a';
                ctx.beginPath();
                ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
                ctx.fill();
                ctx.globalAlpha = 1;
            } else if (pr.weaponId === 'machinegun') {
                ctx.fillStyle = '#facc15';
                ctx.strokeStyle = '#0f172a';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.ellipse(0, 0, 11, 5, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
            } else {
                // Bigger, bold Pistol bullet
                ctx.fillStyle = '#fde047';
                ctx.strokeStyle = '#0f172a';
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.arc(0, 0, pr.radius, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.arc(2, -2, pr.radius * 0.35, 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.restore();
        }
    }

    _drawParticles(ctx, particles) {
        for (const pt of particles) {
            const alpha = Math.max(0, pt.life / pt.maxLife);
            ctx.globalAlpha = alpha;
            ctx.fillStyle = pt.color;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
    }

    _drawFloatingTexts(ctx, texts) {
        for (const ft of texts) {
            const alpha = Math.max(0, ft.life / ft.maxLife);
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.font = `900 ${ft.size}px system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 5;
            ctx.strokeText(ft.text, ft.x, ft.y);
            ctx.fillStyle = ft.color;
            ctx.fillText(ft.text, ft.x, ft.y);
            ctx.restore();
        }
    }

    _drawAmbientParticles(ctx, flakes, mapId = 'snow') {
        ctx.fillStyle =
            mapId === 'desert' ? 'rgba(254, 243, 199, 0.55)' :
            mapId === 'mars' ? 'rgba(253, 186, 116, 0.55)' :
            'rgba(255, 255, 255, 0.78)';
        for (const f of flakes) {
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    _drawScoreboardHud(ctx, engine) {
        const sorted = [...engine.players.values()].sort((a, b) => b.frags - a.frags);
        const targetLabel = Number.isFinite(engine.targetFrags) ? `Goal: ${engine.targetFrags}` : 'Mode: ∞';

        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.76)';
        const boxW = 240;
        const boxH = 40 + sorted.length * 30;
        ctx.beginPath();
        ctx.roundRect(18, 18, boxW, boxH, 12);
        ctx.fill();

        ctx.fillStyle = '#38bdf8';
        ctx.font = 'bold 15px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`SNOWBRAWL  •  ${targetLabel}`, 32, 42);

        sorted.forEach((p, idx) => {
            const y = 70 + idx * 30;
            ctx.fillStyle = p.color.hex;
            ctx.beginPath();
            ctx.arc(38, y - 5, 7, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#f8fafc';
            ctx.font = '600 15px system-ui, sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText(p.name, 54, y);

            ctx.textAlign = 'right';
            ctx.fillStyle = '#fef08a';
            ctx.fillText(`${p.frags}`, 18 + boxW - 16, y);
        });
        ctx.restore();
    }

    _drawKillFeed(ctx, feed) {
        if (!feed.length) return;
        ctx.save();
        feed.forEach((item, idx) => {
            const y = 38 + idx * 32;
            ctx.font = 'bold 15px system-ui, sans-serif';
            const textW = ctx.measureText(item.text).width;
            ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
            ctx.beginPath();
            ctx.roundRect(WORLD_WIDTH - textW - 44, y - 18, textW + 26, 26, 8);
            ctx.fill();

            ctx.fillStyle = '#ffffff';
            ctx.textAlign = 'right';
            ctx.fillText(item.text, WORLD_WIDTH - 30, y);
        });
        ctx.restore();
    }

    _drawCountdown(ctx, countdown) {
        const num = Math.max(1, Math.ceil(countdown));
        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
        ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
        ctx.font = '900 140px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 12;
        ctx.strokeText(String(num), WORLD_WIDTH / 2, WORLD_HEIGHT / 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(String(num), WORLD_WIDTH / 2, WORLD_HEIGHT / 2);
        ctx.restore();
    }
}
