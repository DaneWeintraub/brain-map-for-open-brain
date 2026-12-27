using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Threading.Tasks;
using System.Windows.Forms;

[assembly: AssemblyTitle("BRAIN Map for Open Brain")]
[assembly: AssemblyProduct("BRAIN Map for Open Brain")]
[assembly: AssemblyDescription("Set up or refresh an offline Markdown dashboard")]
[assembly: AssemblyCopyright("Copyright (c) 2026 BRAIN Map for Open Brain contributors")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]

public sealed class Setup : Form
{
    readonly RadioButton local = new RadioButton(), sample = new RadioButton();
    readonly TextBox folder = new TextBox();
    readonly Label selection = new Label(), title = new Label(), hint = new Label(), status = new Label();
    readonly Button browse = new Button(), next = new Button(), back = new Button();
    readonly CheckBox shortcut = new CheckBox();
    readonly string home;
    readonly bool installed;
    readonly Color light = Color.FromArgb(217, 228, 226), accent = Color.FromArgb(161, 226, 134);
    Library review;
    bool working;

    [STAThread]
    public static void Main()
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        try { Application.Run(new Setup(Installation.Home)); }
        catch (Exception e) { MessageBox.Show(e.Message, "BRAIN Map", MessageBoxButtons.OK, MessageBoxIcon.Error); }
    }

    void Place(Control control, string caption, int x, int y, int w, int h)
    {
        control.Text = caption;
        control.SetBounds(x, y, w, h);
        control.ForeColor = light;
        Controls.Add(control);
        var b = control as Button;
        if (b != null) {
            b.FlatStyle = FlatStyle.Flat;
            b.BackColor = Color.FromArgb(35, 51, 57);
            b.FlatAppearance.BorderColor = Color.FromArgb(71, 97, 97);
            b.Cursor = Cursors.Hand;
        }
    }

    public Setup(string location)
    {
        home = location;
        installed = File.Exists(Path.Combine(home, Installation.Marker));
        Text = "BRAIN Map for Open Brain";
        Icon = Icon.ExtractAssociatedIcon(typeof(Setup).Assembly.Location);
        Font = new Font("Segoe UI", 10);
        BackColor = Color.FromArgb(16, 25, 28);
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        AutoScaleDimensions = new SizeF(96, 96);
        AutoScaleMode = AutoScaleMode.Dpi;
        StartPosition = FormStartPosition.CenterScreen;
        ClientSize = new Size(592, 488);
        var brand = new Label();
        Place(brand, "BRAIN MAP   /   OPEN BRAIN                                  1.0.0", 28, 24, 540, 24);
        brand.ForeColor = accent;
        brand.Font = new Font(Font, FontStyle.Bold);
        Place(title, "", 26, 54, 540, 46);
        title.Font = new Font("Segoe UI", 18, FontStyle.Bold);
        Place(hint, "", 28, 105, 532, 54);
        Place(local, "Use a local Markdown folder", 28, 162, 530, 26);
        Place(folder, "", 30, 199, 414, 32);
        folder.AccessibleName = "Path to the wiki or Markdown export";
        folder.BackColor = Color.FromArgb(31, 45, 49);
        folder.BorderStyle = BorderStyle.FixedSingle;
        Place(browse, "Browse...", 454, 195, 108, 34);
        Place(sample, "Try the sample wiki", 28, 245, 530, 26);
        Place(selection, "", 28, 164, 530, 114);
        selection.UseMnemonic = false;
        selection.AutoEllipsis = true;
        selection.BackColor = Color.FromArgb(31, 45, 49);
        selection.Padding = new Padding(12);
        Place(status, "", 28, 286, 532, 78);
        status.ForeColor = accent;
        status.AutoEllipsis = true;
        Place(shortcut, "Create a desktop shortcut to the refresh wizard", 28, 371, 534, 27);
        shortcut.Checked = !installed;
        Place(back, "Cancel", 240, 420, 110, 40);
        Place(next, "Next", 362, 420, 200, 40);
        next.BackColor = accent;
        next.ForeColor = BackColor;
        next.Font = new Font(Font, FontStyle.Bold);
        AcceptButton = next;
        CancelButton = back;
        back.Click += delegate { if (review == null) Close(); else FirstPage(); };
        browse.Click += delegate {
            using (var pick = new FolderBrowserDialog()) {
                pick.Description = "Select your Open Brain wiki or an exported Markdown folder";
                pick.ShowNewFolderButton = false;
                if (Directory.Exists(folder.Text)) pick.SelectedPath = folder.Text;
                if (pick.ShowDialog(this) == DialogResult.OK) {
                    folder.Text = pick.SelectedPath;
                    local.Checked = true;
                }
            }
        };
        folder.TextChanged += delegate { if (folder.Focused) local.Checked = true; };
        sample.CheckedChanged += delegate {
            if (review == null) status.Text = Instructions();
        };
        next.Click += Advance;
        FormClosing += delegate(object sender, FormClosingEventArgs args) { if (working) args.Cancel = true; };
        string saved = Path.Combine(home, "folder.txt");
        string suggestion = Environment.GetEnvironmentVariable("OPENBRAIN_WIKI_DIR");
        if (String.IsNullOrEmpty(suggestion)) {
            var vault = Environment.GetEnvironmentVariable("OPENBRAIN_VAULT");
            if (!String.IsNullOrEmpty(vault)) suggestion = Path.Combine(vault, "wiki");
        }
        folder.Text = installed && File.Exists(saved) ? File.ReadAllText(saved) : suggestion ?? "";
        local.Checked = folder.Text != "" || !installed;
        sample.Checked = !local.Checked;
        FirstPage();
    }

    string Instructions()
    {
        if (sample.Checked) return installed
            ? "Saving the sample replaces your local snapshot and forgets the saved folder. Your original notes stay in place."
            : "Explore a fictional community garden. You can connect your notes later.";
        return "The next step reads Markdown files in this folder and its subfolders. Choose only the folder you want to include. Nothing is uploaded.";
    }

    void FirstPage()
    {
        review = null;
        selection.Visible = false;
        local.Visible = sample.Visible = folder.Visible = browse.Visible = true;
        title.Text = installed ? "Refresh or change your map" : "Choose your notes";
        hint.Text = "Select the wiki used by Open Brain (usually vault\\wiki), or choose a Markdown export from another app. No sign-in is needed.";
        status.Text = Instructions();
        next.Text = "Review";
        back.Text = "Cancel";
        local.Enabled = sample.Enabled = folder.Enabled = browse.Enabled = true;
    }

    async void Advance(object sender, EventArgs e)
    {
        bool finish = false;
        try {
            working = true;
            back.Enabled = next.Enabled = false;
            local.Enabled = sample.Enabled = folder.Enabled = browse.Enabled = false;
            if (review == null) {
                string path = sample.Checked ? "" : folder.Text.Trim().Trim('"');
                if (!sample.Checked && path == "") throw new IOException("Choose a folder or select the sample wiki.");
                status.Text = "Checking notes...";
                review = await Task.Run(() => new Library(path));
                local.Visible = sample.Visible = folder.Visible = browse.Visible = false;
                selection.Text = sample.Checked ? "Sample wiki\nLantern Garden" : "Selected folder\n" + review.Folder;
                selection.Visible = true;
                title.Text = sample.Checked ? "Ready to explore the sample" :
                    review.Count + (review.Count == 1 ? " note found" : " notes found");
                hint.Text = "BRAIN Map saves the app and an unencrypted copy of the selected notes under %LOCALAPPDATA%\\BrainMapForOpenBrain.";
                status.Text = sample.Checked ? Instructions() : "Only this snapshot and your folder path are saved. Reopen BRAIN Map.exe to refresh. Your original notes stay unchanged." +
                    (review.Skipped > 0 ? " Skipped " + review.Skipped + " hidden, linked or excluded entries." : "");
                back.Text = "Back";
                next.Text = installed ? "Save and open" : "Install and open";

            } else {
                bool makeShortcut = shortcut.Checked;
                shortcut.Enabled = false;
                status.Text = "Saving the map...";
                string page = await Task.Run(() => Installation.Install(home, Application.ExecutablePath, review));
                if (makeShortcut) {
                    try { Installation.Shortcut(home, Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory)); }
                    catch (Exception err) {
                        MessageBox.Show(this, "The map was saved, but the shortcut could not be created. Open BRAIN Map.exe in " +
                            home + "\n" + err.Message, Text);
                    }
                }
                Process.Start(new ProcessStartInfo(page) { UseShellExecute = true });
                finish = true;
            }
        } catch (Exception err) {
            FirstPage();
            status.Text = err.Message;
        } finally {
            working = false;
            shortcut.Enabled = next.Enabled = back.Enabled = true;
            if (finish) Close();
            else if (review != null) next.Focus();
        }
    }
}
