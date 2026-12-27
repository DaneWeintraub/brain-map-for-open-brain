using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Text;
using System.Web.Script.Serialization;

// A snapshot is prepared before the user confirms installation. Only the
// selected Markdown tree is read. The app never reads an Open Brain .env.
public sealed class Library
{
    public readonly string Folder;
    public readonly int Count;
    public readonly string Script;
    public readonly int Skipped;
    public Library(string folder)
    {
        Folder = folder;
        if (folder == "") {
            Script = "window.brainSource = null;\n";
            return;
        }
        if (!Path.IsPathRooted(folder) || folder.StartsWith(@"\\") || folder.Length < 4 ||
            folder[1] != ':' || (folder[2] != '\\' && folder[2] != '/'))
            throw new IOException("Choose a local folder using its full path.");
        var root = new DirectoryInfo(folder);
        if (!root.Exists || root.Parent == null || new DriveInfo(root.Root.FullName).DriveType == DriveType.Network)
            throw new IOException("Choose an existing local wiki folder. A drive or network share cannot be used.");
        if ((root.Attributes & FileAttributes.ReparsePoint) != 0)
            throw new IOException("Choose the original local folder instead of a link.");
        Folder = root.FullName.TrimEnd('\\');
        var folders = new Stack<DirectoryInfo>();
        folders.Push(root);
        var files = new List<object>();
        long total = 0;
        int entries = 0;
        while (folders.Count > 0) {
            foreach (var item in folders.Pop().EnumerateFileSystemInfos()) {
                if (++entries > 50000) throw new IOException("Please select a smaller directory with just your wiki or export.");
                if (item.Name.StartsWith(".") || item.Name.Equals("node_modules", StringComparison.OrdinalIgnoreCase) ||
                    (item.Attributes & (FileAttributes.ReparsePoint | FileAttributes.Hidden | FileAttributes.System)) != 0) {
                    Skipped++;
                    continue;
                }
                var dir = item as DirectoryInfo;
                if (dir != null) { folders.Push(dir); continue; }
                var file = (FileInfo)item;
                string ext = file.Extension.ToLowerInvariant();
                if (ext != ".md" && ext != ".markdown") continue;
                using (var input = new FileStream(file.FullName, FileMode.Open, FileAccess.Read, FileShare.Read)) {
                    if (files.Count >= 1000 || input.Length > 1048576 || (total += input.Length) > 16777216)
                        throw new IOException("Select a smaller folder. The limit is 1,000 notes, 1 MiB each and 16 MiB total.");
                    using (var reader = new StreamReader(input, Encoding.UTF8, true))
                        files.Add(new { path = file.FullName.Substring(Folder.Length + 1).Replace('\\','/'),
                            date = file.LastWriteTimeUtc.ToString("o"), text = reader.ReadToEnd() });
                }
            }
        }
        Count = files.Count;
        if (Count == 0) throw new IOException("No Markdown notes found. Choose a folder containing .md or .markdown files.");
        var json = new JavaScriptSerializer { MaxJsonLength = 134217728 };
        var value = json.Serialize(new { installed = true, name = "Saved wiki", files = files, generatedAt = DateTime.UtcNow.ToString("o") });
        Script = "window.brainSource = " + value.Replace("<", "\\u003c").Replace(">", "\\u003e")
            .Replace("\u2028", "\\u2028").Replace("\u2029", "\\u2029") + ";\n";
    }
}

public static class Installation
{
    public const string Program = "BRAIN Map.exe";
    public const string Marker = "brain-map.install";
    private static readonly UTF8Encoding Utf8 = new UTF8Encoding(false);
    public static string Home {
        get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "BrainMapForOpenBrain"); }
    }

    private static void CheckTarget(string path)
    {
        if ((Directory.Exists(path) || File.Exists(path)) && (File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0)
            throw new IOException("Cannot install over a linked file or folder.");
    }

    private static void Write(string path, byte[] bytes)
    {
        CheckTarget(path);
        string temp = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
        try {
            File.WriteAllBytes(temp, bytes);
            if (File.Exists(path)) File.Replace(temp, path, null);
            else File.Move(temp, path);
        } finally { if (File.Exists(temp)) File.Delete(temp); }
    }

    public static string Install(string home, string executable, Library library)
    {
        home = Path.GetFullPath(home).TrimEnd('\\');
        if (library.Folder != "" &&
            ((library.Folder + "\\").StartsWith(home + "\\", StringComparison.OrdinalIgnoreCase) ||
            (home + "\\").StartsWith(library.Folder + "\\", StringComparison.OrdinalIgnoreCase)))
            throw new IOException("Keep the app and your notes in separate folders.");
        string marker = Path.Combine(home, Marker);
        CheckTarget(home);
        if (Directory.Exists(home) && !File.Exists(marker) && Directory.GetFileSystemEntries(home).Length != 0)
            throw new IOException("The application folder contains other files. Please move those files before installing.");
        Directory.CreateDirectory(home);
        CheckTarget(Path.Combine(home, "assets"));
        Write(marker, Utf8.GetBytes("BRAIN Map for Open Brain\n"));
        Directory.CreateDirectory(Path.Combine(home, "assets"));
        string target = Path.Combine(home, Program);
        if (!String.Equals(Path.GetFullPath(executable), target, StringComparison.OrdinalIgnoreCase))
            Write(target, File.ReadAllBytes(executable));
        var assembly = typeof(Installation).Assembly;
        foreach (string name in assembly.GetManifestResourceNames()) {
            if (!name.StartsWith("map/") || name == "map/source.js") continue;
            string relative = name.Substring(4).Replace('/', '\\');
            using (var stream = assembly.GetManifestResourceStream(name))
            using (var buffer = new MemoryStream()) {
                stream.CopyTo(buffer);
                Write(Path.Combine(home, relative), buffer.ToArray());
            }
        }
        Write(Path.Combine(home, "source.js"), Utf8.GetBytes(library.Script));
        Write(Path.Combine(home, "folder.txt"), Utf8.GetBytes(library.Folder));
        return Path.Combine(home, "index.html");
    }

    public static string Shortcut(string home, string desktop)
    {
        string name = "BRAIN Map for Open Brain";
        string shortcut = Path.Combine(desktop, name + ".lnk");
        if (File.Exists(shortcut)) shortcut = Path.Combine(desktop, name + " " + Guid.NewGuid().ToString("N").Substring(0,8) + ".lnk");
        dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
        dynamic link = shell.CreateShortcut(shortcut);
        link.TargetPath = Path.Combine(home, Program);
        link.WorkingDirectory = home;
        link.IconLocation = Path.Combine(home, "assets", "shortcut-icon.ico") + ",0";
        link.Description = "Review and refresh the local Markdown map";
        link.Save();
        return shortcut;
    }
}
