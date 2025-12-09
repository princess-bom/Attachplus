좋지, 이제 **테스트(TDD) 부분 싹 빼고 “실제 쓸 최종 결과물”만** 정리해서 줄게.
아래 세 개면 BRAT에 올릴 준비 거의 끝난 상태라고 보면 돼.

---

## 1. `manifest.json`

```json
{
  "id": "media-embed-helper",
  "name": "Media Embed Helper",
  "version": "1.0.0",
  "minAppVersion": "1.5.0",
  "description": "Automatically saves dragged or selected media files to a specific vault folder and embeds them into your note.",
  "author": "eddy",
  "authorUrl": "https://github.com/your-github-id",
  "isDesktopOnly": false
}
```

> ⚠️ `authorUrl` / `id` / `author` 는 너 GitHub 계정에 맞게 바꿔줘.

---

## 2. `versions.json`

```json
{
  "1.0.0": "1.5.0"
}
```

---

## 3. `main.ts` (최종본)

```ts
import {
	App,
	Editor,
	MarkdownView,
	Notice,
	Plugin,
	PluginSettingTab,
	Setting,
	TFolder,
	normalizePath,
} from "obsidian";

// ------------------------------------------------------------
// 1. Interfaces & Constants
// ------------------------------------------------------------

interface MediaEmbedSettings {
	targetFolder: string;
	useTypeSubfolders: boolean;
	allowUnknownTypes: boolean;
}

const DEFAULT_SETTINGS: MediaEmbedSettings = {
	targetFolder: "Media",
	useTypeSubfolders: false,
	allowUnknownTypes: false,
};

const SUPPORTED_EXTENSIONS = {
	image: ["jpg", "png", "gif", "webp", "jpeg", "svg", "bmp"],
	pdf: ["pdf"],
	audio: ["mp3", "wav", "m4a", "ogg", "flac"],
	video: ["mp4", "mov", "webm", "ogv", "3gp"],
};

// ------------------------------------------------------------
// 2. Service Layer
// ------------------------------------------------------------

export class MediaService {
	constructor(private app: App, private settings: MediaEmbedSettings) {}

	getMediaType(
		extension: string
	): "image" | "pdf" | "audio" | "video" | "other" {
		const ext = extension.toLowerCase();
		if (SUPPORTED_EXTENSIONS.image.includes(ext)) return "image";
		if (SUPPORTED_EXTENSIONS.pdf.includes(ext)) return "pdf";
		if (SUPPORTED_EXTENSIONS.audio.includes(ext)) return "audio";
		if (SUPPORTED_EXTENSIONS.video.includes(ext)) return "video";
		return "other";
	}

	getTargetPath(file: File): string {
		const ext = file.name.split(".").pop() || "";
		let folderPath = this.settings.targetFolder;

		if (this.settings.useTypeSubfolders) {
			const type = this.getMediaType(ext);
			const subfolderMap: Record<string, string> = {
				image: "Images",
				pdf: "Documents",
				audio: "Audio",
				video: "Video",
				other: "Others",
			};
			folderPath = `${folderPath}/${subfolderMap[type]}`;
		}

		return normalizePath(folderPath);
	}

	async ensureFolderExists(folderPath: string): Promise<void> {
		const folders = folderPath.split("/");
		let currentPath = "";

		for (const folder of folders) {
			currentPath = currentPath === "" ? folder : `${currentPath}/${folder}`;
			const existing = this.app.vault.getAbstractFileByPath(currentPath);

			if (!existing) {
				try {
					await this.app.vault.createFolder(currentPath);
				} catch (error) {
					// 경쟁 상태(Race Condition) 방어: 에러 발생 후 다시 확인
					if (!this.app.vault.getAbstractFileByPath(currentPath)) {
						throw error;
					}
				}
			} else if (!(existing instanceof TFolder)) {
				throw new Error(`${currentPath} exists but is not a folder.`);
			}
		}
	}

	async getUniqueFilePath(
		folderPath: string,
		fileName: string
	): Promise<string> {
		const lastDotIndex = fileName.lastIndexOf(".");

		let base = fileName;
		let ext = "";

		// 확장자 분리 로직 (README, .gitignore 등 엣지 케이스 고려)
		if (lastDotIndex > 0) {
			base = fileName.substring(0, lastDotIndex);
			ext = fileName.substring(lastDotIndex);
		}

		let finalName = fileName;
		let counter = 1;
		let fullPath = `${folderPath}/${finalName}`;

		// 중복 파일명 자동 증가 처리
		while (this.app.vault.getAbstractFileByPath(fullPath)) {
			finalName = ext ? `${base} ${counter}${ext}` : `${base} ${counter}`;
			fullPath = `${folderPath}/${finalName}`;
			counter++;
		}

		return fullPath;
	}

	async saveFile(file: File): Promise<string> {
		const folderPath = this.getTargetPath(file);
		await this.ensureFolderExists(folderPath);

		const uniquePath = await this.getUniqueFilePath(folderPath, file.name);
		const arrayBuffer = await file.arrayBuffer();

		// ⚠️ Obsidian 버전에 따라 createBinary 시그니처는 한 번 obsidian.d.ts 로 확인 필요
		// 일부 버전에서는 adapter.writeBinary(...) 를 써야 할 수도 있음.
		// @ts-ignore
		await this.app.vault.createBinary(uniquePath, arrayBuffer);

		return `![[${uniquePath}]]`;
	}
}

// ------------------------------------------------------------
// 3. Main Plugin Class
// ------------------------------------------------------------

export default class MediaEmbedPlugin extends Plugin {
	settings: MediaEmbedSettings;
	mediaService: MediaService;

	async onload() {
		await this.loadSettings();
		this.mediaService = new MediaService(this.app, this.settings);

		this.addSettingTab(new MediaEmbedSettingTab(this.app, this));

		this.addCommand({
			id: "insert-media-file",
			name: "Insert Media File...",
			editorCallback: (editor: Editor) => {
				this.triggerFilePicker(editor);
			},
		});

		// UX: 드래그 시 드롭 허용 표시 (브라우저 기본 동작 방지)
		this.registerDomEvent(document, "dragover", (evt: DragEvent) => {
			if (evt.dataTransfer?.types?.includes("Files")) {
				evt.preventDefault();
			}
		});

		this.registerDomEvent(document, "drop", async (evt: DragEvent) => {
			if (!evt.dataTransfer || !evt.dataTransfer.files.length) return;

			// 안전장치: 에디터 영역(.cm-content) 내부 드랍만 처리
			const target = evt.target as HTMLElement;
			if (!target.closest(".cm-content")) return;

			const activeView =
				this.app.workspace.getActiveViewOfType(MarkdownView);
			if (!activeView) return;

			evt.preventDefault();
			await this.handleFiles(evt.dataTransfer.files, activeView.editor);
		});
	}

	triggerFilePicker(editor: Editor) {
		const input = document.createElement("input");
		input.type = "file";
		input.multiple = true;

		if (!this.settings.allowUnknownTypes) {
			const exts = Object.values(SUPPORTED_EXTENSIONS).flat();
			input.accept = exts.map((e) => `.${e}`).join(",");
		}

		input.onchange = async () => {
			if (input.files && input.files.length > 0) {
				await this.handleFiles(input.files, editor);
			}
		};
		input.click();
	}

	async handleFiles(files: FileList, editor: Editor) {
		const notice = new Notice(`Processing ${files.length} file(s)...`, 0);

		try {
			const embedStrings: string[] = [];

			for (let i = 0; i < files.length; i++) {
				const file = files[i];
				const type = this.mediaService.getMediaType(
					file.name.split(".").pop() || ""
				);

				if (type === "other" && !this.settings.allowUnknownTypes) {
					new Notice(`Skipped unsupported file: ${file.name}`);
					continue;
				}

				const embedLink = await this.mediaService.saveFile(file);
				embedStrings.push(embedLink);
			}

			if (embedStrings.length > 0) {
				editor.replaceSelection(embedStrings.join("\n"));
				new Notice(
					`Successfully embedded ${embedStrings.length} file(s).`
				);
			}
		} catch (error) {
			console.error("Media Embed Error:", error);
			new Notice("Failed to save/embed files.");
		} finally {
			notice.hide();
		}
	}

	async loadSettings() {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
		if (this.mediaService) {
			this.mediaService = new MediaService(this.app, this.settings);
		}
	}

	async saveSettings() {
		await this.saveData(this.settings);
		this.mediaService = new MediaService(this.app, this.settings);
	}
}

// ------------------------------------------------------------
// 4. Settings Tab
// ------------------------------------------------------------

class MediaEmbedSettingTab extends PluginSettingTab {
	plugin: MediaEmbedPlugin;

	constructor(app: App, plugin: MediaEmbedPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();
		containerEl.createEl("h2", { text: "Media Embed Helper Settings" });

		new Setting(containerEl)
			.setName("Target Folder")
			.setDesc("Folder to save media files.")
			.addText((text) =>
				text
					.setPlaceholder("Media")
					.setValue(this.plugin.settings.targetFolder)
					.onChange(async (value) => {
						this.plugin.settings.targetFolder = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Use Type-based Subfolders")
			.setDesc("Organize into /Images, /Video, etc.")
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.useTypeSubfolders)
					.onChange(async (value) => {
						this.plugin.settings.useTypeSubfolders = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Allow Unknown File Types")
			.setDesc(
				"If enabled, unsupported files will be saved and embedded."
			)
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.allowUnknownTypes)
					.onChange(async (value) => {
						this.plugin.settings.allowUnknownTypes = value;
						await this.plugin.saveSettings();
					})
			);
	}
}
```

---

이 상태에서 할 일은:

1. 이 파일들로 리포 만들고
2. `main.ts` 빌드 설정(tsconfig, rollup/ESBuild) 추가하고
3. GitHub에 올린 뒤 BRAT에 `user/repo` 등록해서 바로 써보기.

다음 단계로,

* 실제 Obsidian에서 드래그/드랍 해보면서 UX 튜닝
* PDF 전용 옵션(페이지 지정, 링크 대신 임베드 등)
* 파일명 규칙 커스터마이징

같은 것도 붙여보고 싶으면, 그때 또 같이 설계해보자.
