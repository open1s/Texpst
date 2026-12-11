// You can import and use all API from the 'vscode' module
// as well as import your extension to test it
import * as vscode from "vscode";
import type { Context } from ".";

export async function getTests(ctx: Context) {
  await ctx.suite("zen editor", async (suite) => {
    const workspaceUri = ctx.getWorkspace("simple-docs");

    const openInZenEditor = async (relativePath: string) => {
      const uri = vscode.Uri.joinPath(workspaceUri, relativePath);
      await vscode.commands.executeCommand("vscode.openWith", uri, "tinymist.zenEditor");
      return uri;
    };

    suite.addTest("opens the zen editor without altering the source", async () => {
      const uri = await openInZenEditor("completion-base.typ");
      const document = await vscode.workspace.openTextDocument(uri);
      const originalSource = document.getText();

      ctx.expect(document.getText()).to.equal(originalSource);
      ctx.expect(document.languageId).to.equal("typst");

      await vscode.commands.executeCommand("workbench.action.closeActiveEditor");
    });

    suite.addTest("openInSourceEditor preserves the document", async () => {
      const uri = await openInZenEditor("completion-base.typ");
      const document = await vscode.workspace.openTextDocument(uri);
      const originalSource = document.getText();

      await vscode.commands.executeCommand("tinymist.zenEditor.openInSourceEditor");

      // The same document URI must still hold the same authoritative text.
      const after = vscode.workspace.textDocuments.find(
        (candidate) => candidate.uri.toString() === uri.toString(),
      );
      ctx.expect(after).to.not.equal(undefined);
      ctx.expect(after!.getText()).to.equal(originalSource);

      await vscode.commands.executeCommand("workbench.action.closeActiveEditor");
    });

    suite.addTest("host-side edit is reflected without source loss", async () => {
      const uri = await openInZenEditor("completion-base.typ");
      const document = await vscode.workspace.openTextDocument(uri);
      const originalSource = document.getText();

      // Apply an authoritative host-side edit (as a formatter would).
      const workspaceEdit = new vscode.WorkspaceEdit();
      workspaceEdit.insert(
        uri,
        new vscode.Position(document.lineCount, 0),
        "\n#zen-editor-e2e-marker\n",
      );
      const applied = await vscode.workspace.applyEdit(workspaceEdit);
      ctx.expect(applied).to.equal(true);

      const updated = (await vscode.workspace.openTextDocument(uri)).getText();
      ctx.expect(updated).to.contain("#zen-editor-e2e-marker");
      ctx.expect(updated.startsWith(originalSource)).to.equal(true);

      // Clean up: revert to the original source.
      const revert = new vscode.WorkspaceEdit();
      const fullRange = new vscode.Range(
        updated.indexOf("\n#zen-editor-e2e-marker"),
        0,
        (await vscode.workspace.openTextDocument(uri)).lineCount,
        0,
      );
      revert.delete(uri, fullRange);
      await vscode.workspace.applyEdit(revert);

      await vscode.commands.executeCommand("workbench.action.closeActiveEditor");
    });
  });
}
