from pathlib import Path
import html,base64
s=Path('web/page.html').read_text()
notice='Google YAMNet classification-tflite/1 (Apache 2.0), https://www.kaggle.com/models/google/yamnet/tfLite/classification-tflite/1 。移植为本地 JS，输出精简至语音、猫及喵叫。示例 cat meow © tuberatanka，CC0，https://freesound.org/people/tuberatanka/sounds/110011/ 。'
for k,v in dict(EDITION='内测版',HEAD='null',AUDIO=base64.b64encode(Path('110011.mp3').read_bytes()).decode(),APP=Path('web/app.js').read_text().replace('{{EXTRA}}',Path('web/extra.js').read_text()),WEIGHTS=Path('shared/weights.js').read_text(),CORE=Path('shared/core.js').read_text(),NOTICE=notice,LICENSE=html.escape(Path('APACHE-2.0.txt').read_text())).items():
    s=s.replace('{{'+k+'}}',v)
assert '{{' not in s
Path('index.html').write_text(s)
