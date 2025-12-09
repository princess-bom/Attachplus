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

type MediaType = "image" | "pdf" | "audio" | "video" | "other";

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

const SUPPORTED_EXTENSIONS: Record<Exclude<MediaType, "other">, string[]> = {
  image: ["jpg", "png", "gif", "webp", "jpeg", "svg", "bmp"],
  pdf: ["pdf"],
  audio: ["mp3", "wav", "m4a", "ogg", "flac"],
  video: ["mp4", "mov", "webm", "ogv", "3gp"],
};

const TYPE_SUBFOLDERS: Record<MediaType, string> = {
  image: "Images",
  pdf: "Documents",
  audio: "Audio",
  video: "Video",
  other: "Others",
};

export class MediaService {
  constructor(private app: App, private settings: MediaEmbedSettings) {}

  getMediaType(extension: string): MediaType {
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
      folderPath = `${folderPath}/${TYPE_SUBFOLDERS[type]}`;
    }

    return normalizePath(folderPath);
  }

  async ensureFolderExists(folderPath: string): Promise<void> {
    const segments = folderPath.split("/");
    let currentPath = "";

    for (const segment of segments) {
      currentPath = currentPath === "" ? segment : `${currentPath}/${segment}`;
      const existing = this.app.vault.getAbstractFileByPath(currentPath);

      if (!existing) {
        try {
          await this.app.vault.createFolder(currentPath);
        } catch (error) {
          // Handle race: if another creator finished, ignore.
          if (!this.app.vault.getAbstractFileByPath(currentPath)) {
            throw error;
          }
        }
      } else if (!(existing instanceof TFolder)) {
        throw new Error(`${currentPath} exists but is not a folder.`);
      }
    }
  }

  async getUniqueFilePath(folderPath: string, fileName: string): Promise<string> {
    const lastDotIndex = fileName.lastIndexOf(".");
    let base = fileName;
    let ext = "";

    if (lastDotIndex > 0) {
      base = fileName.substring(0, lastDotIndex);
      ext = fileName.substring(lastDotIndex);
    }

    let finalName = fileName;
    let counter = 1;
    let fullPath = `${folderPath}/${finalName}`;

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

    // Note: In some Obsidian builds, adapter.writeBinary may be required.
    // @ts-ignore
    await this.app.vault.createBinary(uniquePath, arrayBuffer);

    return `![[${uniquePath}]]`;
  }
}

export default class MediaEmbedPlugin extends Plugin {
  settings!: MediaEmbedSettings;
  mediaService!: MediaService;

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

    this.registerDomEvent(document, "dragover", (event: DragEvent) => {
      if (event.dataTransfer?.types?.includes("Files")) {
        event.preventDefault();
      }
    });

    this.registerDomEvent(document, "drop", async (event: DragEvent) => {
      if (!event.dataTransfer || !event.dataTransfer.files.length) return;

      const target = event.target as HTMLElement;
      if (!target.closest(".cm-content")) return;

      const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
      if (!activeView) return;

      event.preventDefault();
      await this.handleFiles(event.dataTransfer.files, activeView.editor);
    });
  }

  triggerFilePicker(editor: Editor) {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;

    if (!this.settings.allowUnknownTypes) {
      const exts = Object.values(SUPPORTED_EXTENSIONS).flat();
      input.accept = exts.map((extension) => `.${extension}`).join(",");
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
    const embeds: string[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const type = this.mediaService.getMediaType(file.name.split(".").pop() || "");

        if (type === "other" && !this.settings.allowUnknownTypes) {
          new Notice(`Skipped unsupported file: ${file.name}`);
          continue;
        }

        const embedLink = await this.mediaService.saveFile(file);
        embeds.push(embedLink);
      }

      if (embeds.length > 0) {
        editor.replaceSelection(embeds.join("\n"));
        new Notice(`Embedded ${embeds.length} file(s).`);
      }
    } catch (error) {
      console.error("Media Embed Error:", error);
      new Notice("Failed to save or embed files.");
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
            this.plugin.settings.targetFolder = value.trim() || "Media";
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
      .setDesc("If enabled, unsupported files will be saved and embedded.")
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
