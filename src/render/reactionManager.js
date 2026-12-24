import { getReactionDefinition, REACTION_ANIMATIONS } from '../config/reactions.js';
import { PALETTE } from '../config/theme.js';

const BASE_BADGE_RADIUS = 24;
const BASE_OFFSET_Y = 26;
const HOVER_EXTRA_OFFSET_Y = 14;
const MIN_RENDER_SCALE = 0.16;

/**
 * ReactionManager — Gerencia e renderiza sinais visuais flutuantes (reações)
 * acima dos veículos do jogador e dos rivais IA na projeção pseudo-3D.
 */
export class ReactionManager {
  constructor() {
    /** @type {Map<string, { persistent: Map<string, object>, temporary: Map<string, object> }>} */
    this.entities = new Map();
    this._seq = 0;
  }

  /**
   * Dispara um sinal temporário para uma entidade (jogador ou rival),
   * respeitando prioridade e duração.
   *
   * @param {string} entityId
   * @param {string} reactionId
   * @param {object} [options]
   */
  triggerReaction(entityId, reactionId, options = {}) {
    if (!entityId) return false;
    const baseDef = getReactionDefinition(reactionId);
    if (!baseDef) return false;

    const duration = options.duration ?? baseDef.defaultDuration ?? 1.5;
    if (!duration || duration <= 0) {
      this.setPersistentReaction(entityId, reactionId, true, options);
      return true;
    }

    const bucket = this._ensureBucket(entityId);
    const def = { ...baseDef, ...options };
    const priority = def.priority ?? 0;

    // Respeita prioridade caso haja um sinal temporário de maior prioridade ativo
    const current = this.getActiveReaction(entityId);
    if (current && current.id !== reactionId && current.priority > priority && !options.force) {
      // Ainda assim registra para assumir se o de maior prioridade encerrar antes
    }

    bucket.temporary.set(reactionId, {
      id: reactionId,
      def,
      priority,
      elapsed: 0,
      duration,
      remaining: duration,
      persistent: false,
      seq: ++this._seq,
    });
    return true;
  }

  /**
   * Liga ou desliga um sinal contínuo enquanto uma condição permanecer ativa
   * (ex: combustível baixo). Não reinicia o timer de animação se já estiver ativo.
   *
   * @param {string} entityId
   * @param {string} reactionId
   * @param {boolean} active
   * @param {object} [options]
   */
  setPersistentReaction(entityId, reactionId, active, options = {}) {
    if (!entityId) return;

    if (!active) {
      const bucket = this.entities.get(entityId);
      if (bucket) {
        bucket.persistent.delete(reactionId);
        if (bucket.persistent.size === 0 && bucket.temporary.size === 0) {
          this.entities.delete(entityId);
        }
      }
      return;
    }

    const baseDef = getReactionDefinition(reactionId);
    if (!baseDef) return;

    const bucket = this._ensureBucket(entityId);
    const existing = bucket.persistent.get(reactionId);
    if (existing) {
      // Permite atualizar animação/cor dinamicamente (ex: 'pulse' -> 'shake' em 0% de combustível)
      // sem reiniciar o timer de animação.
      existing.def = { ...baseDef, ...options };
      existing.priority = existing.def.priority ?? 0;
      return;
    }

    const def = { ...baseDef, ...options };
    bucket.persistent.set(reactionId, {
      id: reactionId,
      def,
      priority: def.priority ?? 0,
      elapsed: 0,
      duration: 0,
      remaining: Infinity,
      persistent: true,
      seq: ++this._seq,
    });
  }

  /**
   * Retorna o sinal ativo de maior prioridade para a entidade (ou null).
   *
   * @param {string} entityId
   */
  getActiveReaction(entityId) {
    const bucket = this.entities.get(entityId);
    if (!bucket) return null;

    let best = null;
    const consider = (entry) => {
      if (!best) {
        best = entry;
        return;
      }
      if (entry.priority > best.priority) {
        best = entry;
      } else if (entry.priority === best.priority && entry.seq > best.seq) {
        best = entry;
      }
    };

    for (const entry of bucket.persistent.values()) consider(entry);
    for (const entry of bucket.temporary.values()) consider(entry);
    return best;
  }

  /**
   * Atualiza timers de animação e remove sinais temporários expirados.
   *
   * @param {number} dt - Delta time em segundos
   */
  update(dt) {
    if (!dt || dt <= 0) return;

    for (const [entityId, bucket] of this.entities.entries()) {
      for (const entry of bucket.persistent.values()) {
        entry.elapsed += dt;
      }

      for (const [reactionId, entry] of bucket.temporary.entries()) {
        entry.elapsed += dt;
        entry.remaining -= dt;
        if (entry.remaining <= 0) {
          bucket.temporary.delete(reactionId);
        }
      }

      if (bucket.persistent.size === 0 && bucket.temporary.size === 0) {
        this.entities.delete(entityId);
      }
    }
  }

  clearEntity(entityId) {
    this.entities.delete(entityId);
  }

  clearAll() {
    this.entities.clear();
  }

  /**
   * Renderiza o sinal ativo centralizado logo acima do veículo no Canvas.
   * Ajusta automaticamente a folga vertical para veículos 'hover' e escala
   * proporcionalmente à distância na projeção pseudo-3D para rivais.
   *
   * @param {CanvasRenderingContext2D} ctx
   * @param {string} entityId
   * @param {object} layout
   * @param {number} layout.anchorX - Centro X do veículo na tela
   * @param {number} layout.anchorY - Topo Y do sprite do veículo na tela
   * @param {number} [layout.scale=1] - Escala proporcional à distância (1 = jogador)
   * @param {number} [layout.clipY=0] - Limite vertical de recorte de colina
   * @param {boolean} [layout.isHover=false] - Se o veículo é do tipo 'hover'
   */
  renderReaction(ctx, entityId, { anchorX, anchorY, scale = 1, clipY = 0, isHover = false }) {
    if (!entityId || scale < MIN_RENDER_SCALE) return;

    const entry = this.getActiveReaction(entityId);
    if (!entry) return;

    const { def, elapsed, duration, remaining, persistent } = entry;
    const clampedScale = Math.min(1.25, Math.max(MIN_RENDER_SCALE, scale));

    // Calcula transformações de animação (pulse, bounce, shake, float_up)
    let animScale = 1;
    let animOffsetX = 0;
    let animOffsetY = 0;
    let alpha = 1;

    switch (def.animation) {
      case REACTION_ANIMATIONS.BOUNCE:
        animOffsetY = -Math.abs(Math.sin(elapsed * 7.5)) * 12 * clampedScale;
        break;
      case REACTION_ANIMATIONS.SHAKE:
        animOffsetX = Math.sin(elapsed * 44) * 5 * clampedScale;
        break;
      case REACTION_ANIMATIONS.FLOAT_UP: {
        const progress = persistent ? (elapsed % 1.4) / 1.4 : Math.min(1, elapsed / Math.max(0.1, duration));
        animOffsetY = -progress * 28 * clampedScale;
        alpha = persistent ? 1 - progress * 0.55 : Math.max(0, 1 - Math.max(0, progress - 0.55) / 0.45);
        break;
      }
      case REACTION_ANIMATIONS.PULSE:
      default:
        animScale = 1 + Math.sin(elapsed * 9.5) * 0.14;
        break;
    }

    // Fade-out suave nos últimos 0.2s de sinais temporários
    if (!persistent && remaining < 0.2) {
      alpha *= Math.max(0, remaining / 0.2);
    }

    const verticalClearance = (BASE_OFFSET_Y + (isHover ? HOVER_EXTRA_OFFSET_Y : 0)) * clampedScale;
    const cx = anchorX + animOffsetX;
    const cy = anchorY - verticalClearance + animOffsetY;

    // Respeita recorte de colina caso o sinal esteja atrás de um morro
    if (clipY && cy - BASE_BADGE_RADIUS * clampedScale > clipY) {
      return;
    }

    ctx.save();
    if (clipY) {
      ctx.beginPath();
      ctx.rect(0, 0, ctx.canvas.width, clipY);
      ctx.clip();
    }

    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.translate(cx, cy);
    ctx.scale(clampedScale * animScale, clampedScale * animScale);

    // Balão/halo arcade opcional atrás do sinal
    if (def.bgBubble) {
      this._drawArcadeBubble(ctx, def, elapsed);
    }

    // Renderiza conteúdo conforme o tipo ('symbol' | 'emoji' | 'sprite')
    if (typeof def.content === 'function') {
      def.content(ctx, BASE_BADGE_RADIUS, def, elapsed);
    } else if (def.kind === 'sprite' && def.content) {
      this._drawSpriteContent(ctx, def.content, BASE_BADGE_RADIUS * 1.4);
    } else {
      this._drawTextContent(ctx, def);
    }

    ctx.restore();
  }

  _drawArcadeBubble(ctx, def, elapsed) {
    const r = BASE_BADGE_RADIUS;
    const glowColor = def.glowColor || def.color || PALETTE.SUNSET_GOLD;
    const pulseBlur = 10 + Math.sin(elapsed * 9.5) * 4;

    ctx.save();
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = pulseBlur;

    // Corpo circular retrô + pequena ponta triangular voltada para o carro
    ctx.fillStyle = def.bubbleBg || 'rgba(43, 27, 78, 0.9)';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(-7, r - 4);
    ctx.lineTo(0, r + 8);
    ctx.lineTo(7, r - 4);
    ctx.closePath();
    ctx.fill();

    // Borda neon marcante
    ctx.strokeStyle = def.bubbleBorder || glowColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  _drawTextContent(ctx, def) {
    const text = String(def.content ?? '!');
    const isEmoji = def.kind === 'emoji';
    const fontSize = isEmoji ? 28 : 34;

    ctx.save();
    ctx.font = isEmoji
      ? `700 ${fontSize}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`
      : `700 ${fontSize}px "Russo One", "Chakra Petch", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';

    // Brilho neon suave
    ctx.shadowColor = def.glowColor || def.color || PALETTE.SUNSET_GOLD;
    ctx.shadowBlur = 12;

    // Contorno escuro espesso para contraste máximo em alta velocidade
    ctx.strokeStyle = def.strokeColor || PALETTE.DEEP_NIGHT;
    ctx.lineWidth = isEmoji ? 5 : 7;
    ctx.strokeText(text, 0, 1);

    // Preenchimento principal vibrante
    ctx.fillStyle = def.color || '#FFD60A';
    ctx.fillText(text, 0, 1);
    ctx.restore();
  }

  _drawSpriteContent(ctx, sprite, size) {
    const half = size / 2;
    if (sprite instanceof HTMLImageElement || sprite instanceof HTMLCanvasElement) {
      ctx.drawImage(sprite, -half, -half, size, size);
      return;
    }
    if (sprite.image) {
      ctx.drawImage(
        sprite.image,
        sprite.sx || 0,
        sprite.sy || 0,
        sprite.sw || sprite.image.width,
        sprite.sh || sprite.image.height,
        -half,
        -half,
        size,
        size,
      );
    }
  }

  _ensureBucket(entityId) {
    let bucket = this.entities.get(entityId);
    if (!bucket) {
      bucket = {
        persistent: new Map(),
        temporary: new Map(),
      };
      this.entities.set(entityId, bucket);
    }
    return bucket;
  }
}
