/**
 * Entry point.
 *
 * Boots the renderer, wires input, registers the scenes and starts the loop.
 * Kept deliberately thin: everything interesting lives in app/ and scenes/.
 */

// Pixi's eval-free shader path: lets the Pages build run under a CSP without 'unsafe-eval'.
import "pixi.js/unsafe-eval";
import { Audio, installUnlockGesture } from "./audio";
import { setMotionReduced } from "./core/mathx";
import { Game } from "./app/Game";
import { SaveData } from "./core/save";
import * as story from "./core/story";
import { attachInput } from "./input/Input";
import { BootScene } from "./scenes/BootScene";
import { GameplayScene } from "./scenes/GameplayScene";
import { PauseScene } from "./scenes/PauseScene";
import { HelpScene } from "./scenes/HelpScene";
import { LevelSelectScene } from "./scenes/LevelSelectScene";
import { MenuScene } from "./scenes/MenuScene";
import { ModeSelectScene } from "./scenes/ModeSelectScene";
import { PreviewScene } from "./scenes/PreviewScene";
import { GameOverScene } from "./scenes/result/GameOverScene";
import { VictoryScene } from "./scenes/result/VictoryScene";
import { SettingsScene } from "./scenes/SettingsScene";
import { StoryScene } from "./scenes/StoryScene";
import { UiKitScene } from "./scenes/UiKitScene";

/** The boot UI that index.html installs before the bundle loads. */
interface BootUi {
  progress(fraction: number): void;
  ready(): void;
  fail(): void;
}

function bootUi(): Partial<BootUi> {
  return (window as unknown as { __boot?: BootUi }).__boot ?? {};
}

function dismissBootSplash(): void {
  const boot = document.getElementById("boot");
  if (!boot) return;
  bootUi().progress?.(1);
  bootUi().ready?.();
  boot.classList.add("gone");
  window.setTimeout(() => boot.remove(), 600);
}

/** A boot failure shows the "couldn't load" state with a TRY AGAIN button. */
function showFatal(err: unknown): void {
  console.error("[neon-serpent] fatal:", err);
  bootUi().fail?.();
}

async function main(): Promise<void> {
  bootUi().progress?.(0.1);
  const game = new Game();
  await game.init();
  bootUi().progress?.(0.7);

  attachInput(game, game.app.canvas);

  const save = SaveData.load();
  bootUi().progress?.(0.8);
  game.difficulty = save.difficulty;
  game.mode = save.mode;

  // A browser will not let a page make a sound until the user has touched it,
  // so the context stays suspended and every cue is a silent no-op until the
  // first gesture unlocks it. Baking is spread across tasks from there.
  const sound = new Audio({ muted: save.muted });
  installUnlockGesture(sound, window);

  // The four visual-effect switches persist (a deliberate divergence from the
  // Python, whose schema never grew the field). Absent keys read as ON, on
  // every device.
  //
  // Bloom used to be the exception, defaulting OFF on a coarse pointer because
  // it is the biggest frame-rate lever a phone player has and no test device
  // existed to say whether it was affordable. One now has: a Galaxy A73 5G
  // holds 60 fps with bloom on, sustained over a minute with no thermal decay,
  // and in fact holds 60 with the whole post chain on at four times the pixel
  // count it ships with. The default cost the game its signature look on every
  // phone to protect a device nobody had measured, so it is gone - and a player
  // on something slower still has the switch and the quality presets
  // (measured 2026-08-26).
  //
  // MOTION, SHAKE and GRAIN are the exception: while the OS asks for reduced
  // motion and the player has not chosen yet, they start OFF. A choice the
  // player has made always wins.
  const osReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
  game.post.fx.setPostFlags({
    bloom: save.effectEnabled("bloom"),
    scanlines: save.effectEnabled("scanlines"),
    grain: save.effectEnabled("grain", osReduced),
  });
  game.post.fx.shakeEnabled = save.effectEnabled("shake", osReduced);
  game.motionEnabled = save.effectEnabled("motion", osReduced);
  setMotionReduced(!game.motionEnabled);

  // The canvas is a picture to assistive technology; the menus are announced
  // through the live region in index.html.
  game.app.canvas.setAttribute("role", "img");
  game.app.canvas.setAttribute("aria-label", "Neon Serpent game");

  // Scenes register themselves here; Game never imports a scene module, which
  // keeps the dependency arrow pointing one way and avoids import cycles.
  game.registerScene("boot", (g) => new BootScene(g));
  game.registerScene("game", (g) => new GameplayScene(g, save, sound));
  game.registerScene("pause", (g) => new PauseScene(g, save, sound));
  game.registerScene("menu", (g) => new MenuScene(g, save, sound));
  game.registerScene("help", (g) => new HelpScene(g, sound));
  game.registerScene("mode", (g) => new ModeSelectScene(g, save, sound));
  game.registerScene("levels", (g) => new LevelSelectScene(g, save, sound));
  game.registerScene("gameover", (g) => new GameOverScene(g, save, sound));
  game.registerScene("victory", (g) => new VictoryScene(g, save, sound));
  game.registerScene("settings", (g) => new SettingsScene(g, save, sound));
  game.registerScene("story", (g) => new StoryScene(g, sound));
  // Development only: reachable by name from the screenshot harness, never
  // linked to from the game itself.
  game.registerScene("preview", (g) => new PreviewScene(g));
  game.registerScene("uikit", (g) => new UiKitScene(g));

  game.start("menu");
  dismissBootSplash();

  // Expose for debugging on a real device, where there is no console to hand.
  // `story` is what lets the screenshot harness hand real Chapter/StoryBeat
  // objects to the story scene, exercising the same duck-typing the game does.
  (window as unknown as { game?: Game; save?: SaveData; sound?: Audio }).game = game;
  (window as unknown as { save?: SaveData }).save = save;
  (window as unknown as { sound?: Audio }).sound = sound;
  (window as unknown as { story?: unknown }).story = story;
}

main().catch(showFatal);
