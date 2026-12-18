# Japanese Flick Keyboard

A 12-key **Japanese flick input** keyboard plugin for [Expressive Keyboard](https://github.com/kotlalipopus/Expressive-Keyboard), in the style of Gboard's Japanese keyboard.

> **日本語:** [Expressive Keyboard](https://github.com/kotlalipopus/Expressive-Keyboard) 用のフリック入力プラグインです。12キー配列、変換候補、小゛゜キー、ひらがな／カタカナ切り替えに対応しています。日本語レイアウトに切り替えると自動で有効になります。

## Demo

### All kana keys

Every kana key, tapped and flicked in all four directions.

![All kana keys](docs/media/kana-keys.gif)

### Function keys

Every non-letter key: backspace (with auto-repeat), cursor arrows, language switch, emoji panel, 小゛゜, punctuation, enter and ABC.

![Function keys](docs/media/function-keys.gif)

### 空白 / 変換: ありがと → アリガト

While text is being composed, the space key becomes **変換** and cycles through the candidates. Here the reading `ありがと` becomes `アリガト`.

![Space key converting ありがと to アリガト](docs/media/convert-space.gif)

## Features

- 12-key flick layout: tap for the base kana, flick **left / up / right / down** for the others, with a popup that shows the options while you drag.
- Composition text with a candidate bar. Tap a candidate or press the space key to cycle through them.
- **小゛゜** key that cycles dakuten, handakuten and small kana (`は → ば → ぱ`, `つ → っ → づ`, `や → ゃ`).
- Hiragana / katakana toggle.
- Backspace that repeats while held, cursor arrows, language switch and emoji panel keys.
- Turns on automatically when you switch to the Japanese language, and turns off when you switch away.
- Follows the keyboard theme colours. The toolbar and suggestion strip stay visible.
- Password fields: kana are typed directly, without composition.

## Layout

```
 ABC    あ     か     さ     ⌫
 ◀      た     な     は     ▶
 Globe  ま     や     ら     空白 / 変換
 Emoji  小゛゜  わ     、。?!  Enter / 確定
```

`Globe`, `Emoji`, `⌫`, `◀`, `▶` and `Enter` are drawn as icons on the keys. While text is being composed, the space key reads **変換** and the enter key reads **確定**.

### Flick table

| Key | Tap | Left | Up | Right | Down |
|-----|-----|------|----|-------|------|
| あ | あ | い | う | え | お |
| か | か | き | く | け | こ |
| さ | さ | し | す | せ | そ |
| た | た | ち | つ | て | と |
| な | な | に | ぬ | ね | の |
| は | は | ひ | ふ | へ | ほ |
| ま | ま | み | む | め | も |
| や | や | （ | ゆ | ） | よ |
| ら | ら | り | る | れ | ろ |
| わ | わ | を | ん | ー | 〜 |
| 、。?! | 、 | 。 | ？ | ！ | … |

## Installation

1. Download `japanese_flick_plugin.js` from this repository.
2. In Expressive Keyboard, open the plugin settings and import the file (the exact menu names may differ between app versions; see the [plugin documentation](https://github.com/kotlalipopus/Expressive-Keyboard/blob/main/PLUGINS.md)).
3. Add Japanese to your keyboard languages if you have not already.
4. Switch to Japanese. The flick keyboard appears automatically.

The plugin asks for one permission, `read_text`. It is used only by the 小゛゜ key to read the character before the cursor when nothing is being composed.

## Usage

- **Type:** tap a key for the base kana, or touch and drag in a direction to pick another one.
- **Convert:** press **空白 / 変換** to cycle through the candidates (see below), or tap a candidate in the suggestion strip.
- **Confirm:** press **確定**, type punctuation, or just keep typing after selecting a candidate.
- **Katakana:** tap the **ア** toolbar button to switch between hiragana and katakana input.
- **Back to QWERTY:** tap **ABC**, or the system ✕ shown in the corner. The **あ** toolbar button turns the flick keyboard on and off.

### How conversion works

When you press 変換, the candidates are cycled in this order:

1. the hiragana reading you typed,
2. the suggestions returned by the keyboard's own Japanese dictionary (kanji and words),
3. the katakana version.

After the katakana version it goes back to the hiragana reading.

> **Note:** this is not a full Japanese IME. The kanji candidates come from the keyboard's word-prediction dictionary, so some readings may return no kanji. Hiragana and katakana are always available.

## Settings

The settings are shown in Japanese inside the app.

| Setting | English | Default |
|---------|---------|---------|
| 日本語レイアウトの言語ID | Language id that turns the flick keyboard on automatically | `ja` |
| 日本語に切り替えたら自動で有効にする | Enable automatically on that language | on |
| カタカナモード | Katakana mode | off |
| フリックの距離 (dp) | Distance needed to count as a flick | 18 |
| フリックのポップアップを表示 | Show the flick popup | on |
| 触覚フィードバック（バイブレーション） | Haptic feedback | on |
| キーボードの日本語辞書を変換候補に使う | Use the keyboard's Japanese dictionary for candidates | on |
| 入力中でないときは全角スペース（　）を入力する | Type a full-width space when nothing is being composed | off |
| ツールバーの高さ (dp) | Toolbar height override (`0` = detect automatically) | 0 |
| 文字の縦位置の調整 (dp) | Vertical text offset for key labels | 0 |
| デバッグログ | Debug log | off |

## Troubleshooting

- **It does not turn on by itself.** Your Japanese language may use a different id. Open the plugin's **診断** (diagnostics) button, read the `current=` value, and put it in *日本語レイアウトの言語ID*. You can always use the **あ** toolbar button. The **診断** button is not pinned to the toolbar; look for it in the plugin's buttons list.
- **The pad overlaps the toolbar.** Increase *ツールバーの高さ (dp)* until it no longer does.
- **Kana look too high or too low on the keys.** Adjust *文字の縦位置の調整 (dp)*.
- **Something else.** Turn on *デバッグログ* and open an issue with the output. The diagnostics line shows `leaks=N`, the number of real keyboard presses that got through the touch capture; it should stay at `0`.

## How it works

The plugin draws the flick pad with `kb.overlay()` and reads touches with `kb.captureTouches()` and the `touch` event, so each gesture types exactly one character. The pad is sized from the keyboard's own keys (`kb.keys()`), which keeps the toolbar visible. Composition uses `kb.setComposing()` and `kb.setSuggestions()`.

Because the pad takes over the touches, the original QWERTY keys are covered while it is on. Tap **ABC** to go back to them.

## Contributing

Issues and pull requests are welcome. Feel free to fork it and change anything.

## License

[Creative Commons Zero License (CC0 1.0)](LICENSE). Do whatever you want with this plugin; no credit is required. 